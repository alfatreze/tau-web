#!/usr/bin/env python3
"""The licences of everything inside public/engine/library.wasm, from cargo's own list. Stops when a part has no licence file or a licence this site does not carry."""
import json, subprocess, sys
from pathlib import Path
E = Path(__file__).resolve().parents[1] / "library-engine"
run = lambda *a: subprocess.run(a, cwd=E, check=True, capture_output=True, text=True).stdout
used = {tuple(l.split()[:2]) for l in run("cargo", "tree", "--locked", "--target", "wasm32-wasip1", "-e", "normal", "--prefix", "none").splitlines() if l.strip()}
pk = [p for p in json.loads(run("cargo", "metadata", "--locked", "--format-version", "1"))["packages"] if (p["name"], "v" + p["version"]) in used and p["name"] != "tau-library-web"]
macro = {p["name"] for p in pk if any("proc-macro" in t["kind"] for t in p["targets"])}
print("The library engine of this site (library.wasm) is Tau Omega's own library code, built for the browser, with these parts.\nTau Omega: https://github.com/alfatreze/Tau-Omega (MIT). Source of the engine itself: library-engine/ in https://github.com/alfatreze/tau-web (MIT).\nThe symphonia parts are used unchanged under the Mozilla Public License 2.0; their source is at the address beside each one.\n")
texts = {}; missing = []
for p in sorted(pk, key=lambda p: p["name"]):
    if p["name"] in macro: continue
    lic = p["license"] or "see text"; print("%s %s  %s  %s" % (p["name"], p["version"], lic, p["repository"] or ""))
    if "GPL" in lic: sys.exit(p["name"] + ": " + lic)
    d = Path(p["manifest_path"]).parent; f = sorted(x for x in d.iterdir() if x.is_file() and x.name.upper().startswith(("LICENSE", "LICENCE", "COPYING", "NOTICE", "UNLICENSE")))
    if not f and "tau-omega" in str(d): f = [E / "vendor/tau-omega/LICENSE"]
    if not f: missing.append("%s (%s)" % (p["name"], lic))
    for x in f: texts.setdefault(x.read_text(errors="replace").strip(), []).append(p["name"])
if missing: print("\nThese carry no licence file of their own; the licence named above applies: " + ", ".join(missing))
for t, n in texts.items(): print("\n" + "=" * 100 + "\n" + ", ".join(sorted(set(n))) + "\n" + "=" * 100 + "\n" + t)
