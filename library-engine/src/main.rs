//! look CARD                      what the library on the card is
//! update CARD DATA [--even] [SOURCE ...]  adds the sources (files or folders), then brings covers, names, lyrics, the index and TAU's own saved data in line
//! With --even before the sources, songs without volume tags get them in their copy (every song is listened to: slow).
//! CARD is the card's root and DATA a folder outside it (earlier copies). One JSON line per step on standard output: {"step":..} while working, {"result":..} or {"error":..} at the end.
//! In the browser CARD is a view of the real card on which nothing is written: the page shows the outcome first and writes it afterwards.
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tau_core::{Progress, TauError, convert, ledger, lyrics, refresh, sync, user_state::card};

const MEDIA: &str = "Assets/tau/common";
static DATA: OnceLock<PathBuf> = OnceLock::new();
const PREFIX: &str = "/Assets/tau/common/";

fn say(v: Value) {
    println!("{v}");
}

fn library(root: &Path) -> Value {
    let state = refresh::index_state(root);
    let mut albums = Vec::new();
    if let Ok(bytes) = std::fs::read(root.join("tau-library.tdb"))
        && let Ok(ix) = tau_core::parse(&bytes)
    {
        albums = shelf(&ix);
    }
    json!({ "state": state, "albums": albums })
}

/// Albums in the player's order: name, artist, tracks.
fn shelf(ix: &tau_core::Index) -> Vec<Value> {
    let at = |o: usize| u32::from_le_bytes(ix.data[o..o + 4].try_into().unwrap_or_default());
    let half = |o: usize| u16::from_le_bytes(ix.data[o..o + 2].try_into().unwrap_or_default());
    let words = ix.sections.get("strings").map_or(&[][..], |s| &ix.data[s.0..s.0 + s.1]);
    let text = |o: u32| {
        let t = words.get(o as usize..).unwrap_or_default();
        t.iter().take_while(|b| **b != 0).map(|b| char::from(*b)).collect::<String>()
    };
    let (Some(al), Some(ar)) = (ix.sections.get("albums"), ix.sections.get("artists")) else { return Vec::new() };
    (0..ix.counts.albums as usize)
        .map(|i| {
            let r = al.0 + i * 20;
            json!({ "title": text(at(r)), "artist": text(at(ar.0 + half(r + 8) as usize * 8)), "tracks": half(r + 14) })
        })
        .collect()
}

fn update(root: &Path, data: &Path, even: bool, sources: &[PathBuf]) -> Result<Value, TauError> {
    let mut last = String::new();
    let mut watch = |p: Progress| {
        let v = json!({ "step": p.stage, "done": p.done, "total": p.total, "path": p.path });
        let line = v.to_string();
        if line != last {
            println!("{line}");
            last = line;
        }
        true
    };
    std::fs::create_dir_all(root)?;
    let before = refresh::index_state(root);
    let mut warnings = Vec::new();
    let (mut added, mut same, mut converted, mut skipped, mut songs) = (0, 0, 0, Vec::new(), Vec::new());
    if !sources.is_empty() {
        let options = sync::PlanOptions {
            art_sidecar_pal256: true,
            convert: convert::ConvertSettings {
                enabled: true,
                replaygain: if even { convert::ReplayGainMode::AddMissing } else { convert::ReplayGainMode::Off },
                ..Default::default()
            },
            ..Default::default()
        };
        let mut plan = sync::plan(sources, root, PREFIX, options, &mut Some(&mut watch))?;
        skipped = plan.skipped.iter().map(|s| json!({ "file": s.source, "why": s.reason })).collect::<Vec<_>>();
        songs = plan.items.iter().filter_map(|i| i.transform.as_ref().map(|t| json!({ "file": i.destination, "why": t.reason }))).collect();
        // A song that is copied as it is becomes a second name of the same file: the page copies it from the visitor's own file, so it never passes through memory.
        let (mut linked, mut again) = (0, 0);
        for i in &mut plan.items {
            if i.state != sync::CopyState::Same && i.transform.is_none() && i.rewrite.is_none() && i.cover.is_none() {
                if let Some(folder) = i.destination.parent() {
                    std::fs::create_dir_all(folder)?;
                }
                if i.destination.exists() {
                    std::fs::remove_file(&i.destination)?;
                }
                std::fs::hard_link(&i.source, &i.destination)?;
                i.state = sync::CopyState::Same;
                linked += 1;
            }
        }
        // A song that cannot be read is left out with the reason; the others go on.
        let r = loop {
            let mut at = None;
            let mut mark = |p: Progress| {
                at = p.path.clone().or(at.take());
                watch(p)
            };
            match sync::execute(&plan, &plan.id, &mut Some(&mut mark)) {
                Ok(r) => break r,
                Err(e) => {
                    let Some(i) = at.and_then(|a| plan.items.iter().position(|i| i.destination == Path::new(&a) && i.state != sync::CopyState::Same)) else { return Err(e) };
                    let bad = plan.items.remove(i);
                    skipped.push(json!({ "file": bad.source, "why": format!("this file could not be read: {e}") }));
                    for done in &mut plan.items[..i] {
                        if done.state != sync::CopyState::Same {
                            done.state = sync::CopyState::Same;
                            again += 1;
                            converted += usize::from(done.transform.as_ref().is_some_and(|t| t.kind.is_some()));
                        }
                    }
                }
            }
        };
        skipped.extend(no_cover(&plan.art_sidecars));
        (added, same, converted) = (r.copied + linked + again, r.unchanged - linked - again, converted + r.converted);
        warnings.extend(r.warnings);
    }
    say(json!({ "step": "library" }));
    let plan = refresh::plan_refresh(root)?;
    if let Some(why) = &plan.refused {
        return Ok(json!({ "refused": why, "findings": plan.findings }));
    }
    let backups = data.join("refresh");
    std::fs::create_dir_all(&backups)?;
    let done = refresh::execute_refresh(root, &plan, &plan.id, &backups)?;
    say(json!({ "step": "covers" }));
    let covers = sync::plan_cover_files(root)?;
    let made = if covers.items.is_empty() { 0 } else { sync::execute_cover_files(root, &covers, &covers.id)? };
    skipped.extend(no_cover(&covers.items));
    let covers = made - covers.items.iter().filter(|i| !i.destination.is_file()).count();
    let settled = card::settle(root);
    if lyrics::wanted(root) && lyrics::needs_write(root) {
        lyrics::write_for_library(root);
    }
    let mut notes = settled.messages();
    notes.extend(card::take_notices());
    Ok(json!({
        "before": before, "added": added, "same": same, "converted": converted, "conversions": songs, "skipped": skipped,
        "renamed": done.renamed, "renames": plan.renames, "playlists_rewritten": done.playlists_rewritten, "stubs": done.stubs_removed, "covers": covers,
        "findings": plan.findings, "warnings": warnings, "notes": notes, "favorites_moved": settled.moved(), "library": library(root),
    }))
}

/// Covers that could not be made: the picture is damaged, or not what its name says.
fn no_cover(items: &[sync::ArtSidecarItem]) -> impl Iterator<Item = Value> + '_ {
    items.iter().filter(|i| !i.destination.is_file()).map(|i| json!({ "file": i.cover_source, "why": if i.from_embedded { "the picture inside this song cannot be read, so the album has no cover" } else { "this picture cannot be read, so the album has no cover" } }))
}

fn main() {
    let args: Vec<PathBuf> = std::env::args_os().skip(1).map(PathBuf::from).collect();
    let word = args.first().and_then(|a| a.to_str()).unwrap_or("").to_string();
    let out = match (word.as_str(), args.get(1), args.get(2)) {
        ("look", Some(c), _) => Ok(library(&c.join(MEDIA))),
        ("update", Some(c), Some(d)) => {
            card::register_store(d);
            // What was read from each song is remembered, so the next update reads only new and changed ones.
            let _ = DATA.set(d.clone());
            ledger::register_locator(|_| DATA.get().map(|d| d.join("songs.json")));
            let even = args.get(3).is_some_and(|a| a == "--even");
            update(&c.join(MEDIA), d, even, &args[3 + usize::from(even)..])
        }
        _ => Ok(Value::Null),
    };
    match out {
        Ok(v) => say(json!({ "result": v })),
        Err(e) => say(json!({ "error": e.to_string(), "code": format!("{:?}", e.code()) })),
    }
}
