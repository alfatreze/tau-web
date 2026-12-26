# Tau web

This is a Vite website, so `index.html` must be served rather than opened directly from Finder.

```sh
npm install
npm run dev
```

Then open the local URL Vite prints (normally `http://127.0.0.1:5173`).

To make a production bundle:

```sh
npm run build
npm run preview
```

## Pages

| Page | What it does |
|---|---|
| `library.html` | Add music to the card and update the library, in the browser (`?practice` uses a pretend card) |
| `new.html` | What TAU 0.9 brought, on the live player |
| `meters.html` | The player running live, the built-in and community meters, a check for your own `.tmeter`, install, submit |
| `themes.html` | The built-in themes, and themes from listeners; submit |
| `theme-editor.html` | Make a 0.9 theme and see it on the player's screens |
| `admin.html` | The owner's review queue; needs the admin key |

The previews are not drawings. `public/player/screens.wasm` is Tau Alpha's own screen code compiled for the browser (`tools/screens/` in the Tau Alpha repository, compared there with real Pocket screenshots). Community meters run inside it on a small RISC-V interpreter. Refresh it, the built-in meters, the palette and the Meter Lab with:

```sh
python3 tools/sync-tau.py ../tau-alpha RELEASE_ZIP
tools/build-library.sh [TAU_OMEGA_CHECKOUT]      # the library page: Tau Omega's own library code as public/engine/library.wasm, with its notices
```

Card and file handling is in `src/card/`. Its output is compared byte for byte with Tau Alpha's Python tools (`npm test`). Add `?practice` to the address of any page to try installing on a pretend card in the browser.

TAU itself is installed from `public/core/` (the release zip, copied there by `tools/sync-tau.py` with its SHA-256 in `src/data/firmware.json`), in `src/card/core.js`. A listener's own themes are written into the player's saved data, `Saves/tau/alfatreze.TAU/tau-user.bin`: `src/card/user-file.js` (compared with the player's C code) and `src/card/themes.js`. Every other part of that file is copied unchanged, and `src/card/copies.js` keeps a copy in the browser before every change. These rules are Tau Omega's; `test/cross.test.mjs` runs its code and this code on the same file.

## Submissions and hosting

One Cloudflare Worker (`worker/`, `wrangler.jsonc`) serves the site and its API: D1 keeps the records, KV the files. A second tiny Worker (`worker/redirect/`) sends the bare domain to `alpha.`. An upload is checked and stored, never run on the server, and is public only after the owner approves it.

```sh
npm run build
npx wrangler deploy
npx wrangler secret put ADMIN_KEY      # once: at least 16 characters; until then the review page is closed
```

Locally: put `ADMIN_KEY=...` in `.dev.vars`, run `npx wrangler d1 execute tau-site --local --file worker/schema.sql`, then `npx wrangler dev`.

## License and credits

### What the MIT license covers

[`LICENSE`](LICENSE) applies **only to Tau Web's original website source code and documentation**. It does not relicense, override, or grant permission to reuse every file in this repository. Third-party assets, dependencies, hardware-project components, and the downloadable product archives keep their own terms. A public MIT label on this repository must not be read as “everything here is MIT.”

### Materials bundled or loaded by the website

| Material | License / terms | Where it comes from |
|---|---|---|
| Pocket casing, controls, board model, and screen mask | **AGPL-3.0** as declared by Pocket Sync; not covered by this repository's MIT grant. The exact upstream source files are bundled unchanged, and the full license is included at [`public/licenses/pocket-sync/AGPL-3.0.txt`](public/licenses/pocket-sync/AGPL-3.0.txt). See [`ATTRIBUTION.md`](ATTRIBUTION.md) and the deployed [asset notice](public/assets/pocket-sync/NOTICE.md). | `public/assets/pocket-sync/` and `public/assets/pocket-sync-board.glb`; source mapped to a pinned upstream commit in [`ATTRIBUTION.md`](ATTRIBUTION.md) |
| Five demo music tracks | **CC0**; individual creators and source pages are listed in [`ATTRIBUTION.md`](ATTRIBUTION.md). | `public/assets/music/`; OpenGameArt |
| Three.js | **MIT**; browser runtime dependency. | [Three.js](https://github.com/mrdoob/three.js) |
| Player screens and built-in meters | **Apache-2.0** with the notices of Tau Alpha, in [`public/player/`](public/player/). | [Tau Alpha](https://github.com/alfatreze/Tau-Alpha) |
| Vite | **MIT**; build/development tool only, not shipped as a browser dependency. | [Vite](https://github.com/vitejs/vite) |
| Space Grotesk, DM Mono, Instrument Serif | **SIL Open Font License 1.1 (OFL)**; served from this site. | [Fontsource](https://fontsource.org/) |

Pocket Sync declares AGPL-3.0 for its project, and these model files are distributed under those terms. The model is served as a separately licensed asset; the website's MIT license does not replace the model license, and the model's license does not automatically relicense unrelated Tau Web code. The deployed site provides the model files in their original source/interchange forms, the AGPL text, and nearby source/license directions. Asset-level provenance is documented in [`ATTRIBUTION.md`](ATTRIBUTION.md).

### Other projects referenced by the hardware technical page

These are credited because they contribute to or inform the **Tau hardware products** described by `technical.html`; they are not dependencies of Tau Web's front-end source. Their licenses still matter to those product sources or releases and are not replaced by Tau Web's MIT license.

| Project | Upstream license / terms | Scope noted by the source project |
|---|---|---|
| [HarpMudd MP3 Player](https://github.com/harpmudd/HarpMudd.mp3player) | **MIT** | Original upstream player/core baseline. |
| [Helix MP3 decoder](https://github.com/ultraembedded/libhelix-mp3) | **RealNetworks Public Source License 1.0 (RPSL)**; RCSL applies only where separately licensed by RealNetworks. This is not MIT. | Decoder source; preserve its own notices and source obligations. |
| [VexRiscv](https://github.com/SpinalHDL/VexRiscv) | **MIT** | Soft CPU. |
| [SpinalHDL](https://spinalhdl.github.io/SpinalDoc-RTD/master/SpinalHDL/Introduction/License.html) | **LGPL** for `spinal.core`; **MIT** for `spinal.lib` and other repository material, per its license documentation. | CPU-generation tooling/library; do not collapse the two terms into one. |
| [agg23 SDRAM / I²S bridge](https://github.com/agg23) and Tau Alpha's APF data loader | **MIT** (per Tau Alpha's source notices). | Hardware support components; see Tau Alpha's [NOTICE](https://github.com/alfatreze/Tau-Alpha/blob/main/NOTICE.md) and [attributions](https://github.com/alfatreze/Tau-Alpha/blob/main/docs/ATTRIBUTIONS.md). |
| [picojpeg](https://github.com/richgel999/picojpeg) | **Public domain**, with an **MIT alternative** where public-domain treatment is not accepted. | JPEG decoder. |
| [Inter](https://github.com/rsms/inter/blob/master/LICENSE.txt) | **SIL OFL 1.1** | Font source; generated font data retains applicable font terms. |
| [Analogue Pocket Framework](https://www.analogue.co/developer) | Analogue's embedded APF license notices and Pocket EULA; **not MIT**. | Framework files; the notice in each applicable file and the EULA control. |

### Downloadable Tau product archives

The ZIP files under `public/downloads/` are separate Tau Alpha and Tau Omega product releases, **not part of the website's MIT grant**. The Alpha project has mixed component terms—including RPSL, OFL, APF, and MIT notices—in addition to its own MIT code; its [NOTICE](https://github.com/alfatreze/Tau-Alpha/blob/main/NOTICE.md) and [third-party attributions](https://github.com/alfatreze/Tau-Alpha/blob/main/docs/ATTRIBUTIONS.md) explain those boundaries. Tau Omega's Cargo workspace declares **MIT OR Apache-2.0** for its packages. The currently linked release archives do not visibly include license/notice files; confirm the release packaging and include the applicable notices before redistributing those binaries. Check each product's own source notices before reusing or redistributing its archive.

The source project and public upstream links are given so that license terms remain discoverable. This README is a provenance summary, not legal advice or a substitute for the full license texts. No endorsement by the listed third-party authors is implied.

## Homepage Pocket assembly

The hero loads the December 1, 2026 Analogue Pocket Assembly body export, with a live LCD and animated button controls. See the [asset notes and license](public/assets/pocket-assembly/README.md).

## Pocket model v2 workbench

The model lab loads `public/assets/pocket-v2/pocket-v2.glb`, an editable visual reconstruction with independent controls and display layers. Visit `/model-lab.html` to inspect opaque/translucent finishes, reversible assembly explosion, three screen-cover treatments, interactive canvas content, UV calibration, and local video textures.

Blender source, previews, part metadata, accuracy limits and references are in [`public/assets/pocket-v2/`](public/assets/pocket-v2/README.md). The reconstruction's small dimensions and internal component layout are estimates; it is not a manufacturing model. The legacy Pocket Sync licensing table above describes the retained legacy assets, not this newly authored assembly.

Rebuild with Blender using `tools/build-pocket.py`; verify the exported contract with `node tools/check-pocket.mjs`, then run `npm run build`.

### Fusion exterior refresh (2.8)

The Fusion export remains one input to the workbench, but it is not authoritative where it conflicts with Analogue's user-guide drawings. `outputs/pocket-fusion/Guide-Left-mm.dxf`, `Guide-Right-mm.dxf` and `Guide-Rear-mm.dxf` now take priority for shell silhouettes and rear-cover geometry. The GLB's upper rear depth and battery-cover lower return are rebuilt from the metric side profiles; other Fusion-derived parts and estimated internals remain under review. See the asset-level README and `manifest.json` for scope and remaining limits.
