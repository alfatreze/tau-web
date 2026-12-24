# Tau Pocket model v2

An editable visual reconstruction of Analogue Pocket for Tau Web. Updated 18 October 2026.

## Deliverables

- `pocket-v2.blend`: editable Blender 5.2 source, assembled with a studio camera and lights.
- `pocket-v2.glb`: web assembly; metres, Y-up, front +Z; named roots and glTF extras.
- `manifest.json`: root parts, actions, and explosion vectors in metres.
- `assembled.png`, `rear.png`, `exploded.png`: source-model previews.
- `validation.json`: exported-model geometry and animation-contract checks.

The workbench at `../../../model-lab.html` uses this exact GLB. The Tau homepage uses the same asset with its existing music player canvas and actions.

## Evidence and accuracy

Analogue's FAQ states 5.86 inches tall × 3.46 inches wide × 0.86 inches thick. The model uses the nominal metric envelope 149 H × 88 W × 22 D mm; side controls extend slightly beyond the body. The manufacturer's display specification is 3.5-inch, 1600 × 1440. The current Fusion-derived active surface is 67.82312 × 61.04990 mm; these exported dimensions take precedence over the earlier diagonal-based estimate.

Fine geometry is estimated from product renders and repair photographs: lens dimensions/thickness, button centres and travel, fillets, wall thickness, PCB and battery dimensions, port placement, fasteners and component positions. This is a web visualization, not a manufacturing model or measured digital twin. Small board components are a deterministic representative field, not a component-accurate PCB reconstruction. Rendered battery lettering is illustrative. The exploded glass/LCD spacing is illustrative and does not establish that bonded layers are serviceable separately.

References inspected:
- https://www.analogue.co/pocket
- https://www.analogue.co/support/resource/pocket-faq
- https://www.analogue.co/press/5-Analogue%20Pocket
- https://rejor.works/project/analogue-pocket
- https://rejor.works/wp-content/uploads/2023/10/clear-Exploded.jpg
- https://rejor.works/wp-content/uploads/2023/10/03-clear-frontal-bottom-2.jpg
- https://rejor.works/wp-content/uploads/2023/10/clear-closeups.jpg
- https://assets-prd.ignimgs.com/2021/12/11/2-pocket-exploded-1639181567219.png
- https://www.ifixit.com/Guide/Analogue+Pocket+Buttons+Replacement/163396
- https://www.ifixit.com/Guide/Analogue+Pocket+Main+Board+Replacement/163398
- https://www.analogue.co/developer/docs/openfpga/overview
- https://www.analogue.co/developer/docs/openfpga/external-hardware

Analogue's user manual v1.3 (April 2024), pages 4–5, was also retrieved as web text from a mirror for port/control names. The original manual/protector PDF endpoints returned access errors; no dimensional drawing was obtained from them.

Rejor identifies the 2023 visualization client as Analogue and collaborator as Studio Foss. Those images are reference material; none is embedded as a model texture or distributed in this asset folder. This model is newly constructed geometry; it contains no Pocket Sync mesh data. Existing legacy Pocket Sync files retain the attribution and licensing documented in the site's ATTRIBUTION.md. Analogue product names and design belong to their respective owners. Tau's project license covers the newly authored generator and visualization assets to the extent of the author's rights.

## Scene contract

27 roots / 13 controls / approximately 163k triangles / 6.1 MiB GLB.

Root `extras.part`: `shell`, `internal`, `control`, `display`, `screen`, or `glass`.
Root `extras.explode`: target displacement at full explosion, in metres in glTF axes.
Control `extras.action`: application action; `pressAxis` and `travel` define independent local press translation. Shoulder roots also provide `hingeAxis`. D-pad tilt is applied at its own fulcrum.

`Screen_Surface` is the only dynamic image surface, beneath `Screen_Glass`, with UV 0..1 over the active area. Use texture.flipY=false for these exported UVs, and sRGB for color textures. Input raycasts skip glass, and use the first visible surface to avoid clicking rear controls through opaque geometry. Volume up and volume down have separate roots, caps, press motion, and actions. The power cap is a separate mint capsule.

## Workbench

- Opaque, translucent and metallic shell finishes.
- Reversible 0–100% exploded view from saved assembled transforms.
- Direct image surface, independent reflection layer, and physical transmissive glass.
- Canvas UI with independent controls and on-screen interaction.
- UV/color chart with a circular aspect-ratio check.
- Included synthetic video test clip for immediate widescreen/letterbox comparison.
- Local video through Three.js VideoTexture, with letterboxing and user-controlled playback. Files stay in the browser; no upload is performed.

The physical glass variant can soften or wash out the display, particularly with multiple transmissive layers. Subtle reflections are the default. This choice is aesthetic and performance-driven, not a measured optical simulation. Profile real phones before choosing a final quality budget. No mobile frame-rate claim is made.

## Rebuild and verify

From the Tau Web directory:

    /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/build-pocket.py
    node tools/check-pocket.mjs
    npm run build
    npm run dev

Open `/model-lab.html`. Node validation checks names, dimensions/units, finite vertices, full screen UV coverage, 10:9 ratio, independent press motion, reversible explosion, glass modes, and transmission settings. Additional geometry checks enforce positive face-button spacing, concealed retention flanges, shallow concavity, exposed side/shoulder caps, bottom-port order and unobstructed connector throats. Browser inspection additionally covers independent volume up/down actions, opaque shell front/side/bottom views, screen orientation, UI actions, the hero's face-button interaction the physical-glass variant, and actual test-clip playback with letterboxing. Local-video playback remains dependent on browser codec support and the selected file.

## Controls and ports revision (2.1)

Reviewed against assembled and disassembled iFixit photos, including the bottom/USB view, side power/volume close-up, bare shell with buttons removed, and rear cover/shoulders. Face caps are now 9 mm diameter on a 12.23 mm adjacent pitch; their previously visible retention rings sit behind the face plate. X/Y have a shallow 0.22 mm dish instead of deep spherical cups. Controls remain visual estimates, not measured replacements.

The left edge has two separate +/- caps above the mint power capsule; round speaker holes sit above them. Rear shoulders sit beside the base of the cartridge recess, and the rear cover fits around their corners. Bottom ports are Link, USB-C, LED, IR, and audio (left to right in front coordinates), with distinct apertures and recessed interiors. The microSD slot is on the right. View shortcuts are provided for front, bottom, left, right and rear inspection.

New geometry verification fires rays through each port mouth to confirm the shell, PCB and shield do not seal its interior, and through each side/shoulder cap to confirm that it is exposed through its housing.

## Rear assembly revision (2.2)

The production rear photograph and iFixit shoulder-board teardown informed a rebuilt cartridge well with a continuous recessed floor, raised side rails, insertion arrow and narrow connector slot. Gold contacts sit inside the connector housing; only the small retention tabs remain visible from the rear. The cover has 17 actual V grooves, a subtle molded logo and four recessed black Torx heads. Mirrored shoulder caps fit the cover reliefs and pivot independently with shallow travel. The U-shaped shoulder board remains a visual approximation.

Geometry checks now verify the cartridge-floor step, raised rails, external groove depth, recessed black screws and shoulder pivot travel. These features remain photo-based estimates, not measured tolerances.

## Housing profile revision (2.3)

Replaced uniform 3D box rounding with an extruded housing outline. The sides share a flat 88 mm envelope across the front/rear seam, with only a small edge break. The lower silhouette uses a larger radius than the top, including the battery cover. The rear shell and cartridge floor stop below the front top edge. The 2.5 mm top step and 6 mm outer bottom radius are photo estimates. Validation checks the top step, flush side planes and broader bottom silhouette.

## Upper back depth revision (2.4)

The side profile now steps inward above the shoulder controls: the lower cover reaches the rear plane at -11 mm, while the upper cartridge-area side rails end at -7.4 mm. The cartridge floor is recessed a further 1 mm. Previously those upper rails incorrectly retained the full lower-body depth. The iFixit side/power close-up, assembled rear view and opened rear-shell photo support this stepped construction; the numeric depths remain estimates. Rear rays verify both upper and lower planes separately.

## Upper profile and shoulder revision (2.5)

Recalibrated against page 3 of Analogue's July 2020 press sheet, which contains aligned front, rear and side views: https://assets.analogue.co/misc/ANLG_PKT_JULY_27_NEWS.92ec9c92b7d76849c543a14fda312013.pdf . This is a pre-production render, cross-checked against production iFixit photographs. The upper side plane is approximately half the full lower depth, rather than the shallow step in revision 2.4. Upper housing and cartridge floor now terminate near the device depth mid-plane; side controls and the representative PCB move forward to fit that envelope. Shoulder caps wrap from the shallow upper back to the lower rear plane, with a substantially rounded outer return and tighter inner corners. All derived depths/radii remain visual estimates.

The upper panel now closes into the front top rim; its small top margin replaces the excessive 2.5 mm setback used in revision 2.3. Upper support bosses and the shoulder connector remain concealed after thinning the housing.

## Shell seam and bonded lens revision (2.6)

The lower side seam is at depth zero: rear surface -11 mm, front shell face +9.5 mm and lens face +11.05 mm. This gives approximately equal front/rear sections including the bonded cover. The 1.5 mm lens starts at +9.55 mm, seated against the +9.5 mm shell rim through the thin black border/bonding layer. The prior open space between front rim and glass is removed. Face controls move with the front face; port cutouts span both shells at their common seam. Tests check shell ownership on each side of the seam and lens-to-rim separation. Shoulder caps retain their revised rounded wrap.

## Orthographic review revision (2.7)

The workbench now uses an orthographic camera and axis-aligned Front, Rear, Left, Right, Top and Bottom presets. Reset returns to an angled orthographic overview. Side review exposed caps hidden by the outer housing edge; the mirrored shoulder outlines and matching reliefs now reach that edge. Top review exposed a missing cartridge shelf, which now closes the sightline through to the bottom sockets while retaining the connector slot. Tests fire rays from exact side and top directions to preserve those fixes.

## Fusion exterior refresh (2.8)

The web model now uses the latest 18 October 2026 Fusion design for the front and rear housings, cartridge shelf, power and volume caps, mirrored rear screws, and the Link, USB-C and audio connector inserts. Bottom-port locations follow the Fusion parameters: Link −14.5 mm, USB-C 0 mm, LED 11.2 mm, IR 16.4 mm, and audio 24.9 mm from the centerline. The side microSD slot follows the Fusion height parameter at 33.50073 mm. All source dimensions are metric.

The 88 × 149 × 22 mm shell uses 11 mm front and rear depths, 2 mm walls, and a 1.1 mm side inset on the lower rear cover. The separate front/volume edge details, shell radii, cartridge shelf and rear screw centers are listed in `manifest.json`. The workbench's named controls and display layers remain interactive.

The PCB, screen stack, face-button controls and small interior parts remain from the Three.js visualization. The microSD slot's depth and LED/IR inserts remain estimates. The model is for web visualization, not manufacturing. The Blender file is regenerated from this GLB as an editable mesh snapshot; the Fusion `.f3d` remains the parametric source.


## Rear shell / battery-panel correction (3.1)

The earlier full-height “battery carrier” interpretation is retired. The rear housing is a continuous full-height part containing the cartridge opening and button-retaining details. The removable battery panel is a separate, shallow lower cover, ending at the shoulder/button band; its four screws and upper hook engagement are supported by the supplied teardown images and the [iFixit rear-shell replacement guide](https://www.ifixit.com/Guide/Analogue+Pocket+Rear+Shell+Replacement/163334). The internal battery tray/retaining features belong behind this lower panel and must remain low, rather than becoming a second full-height plate.

Rear outline is compared to the supplied technical drawing and refreshed orthographic captures from the open Fusion design. Current estimates: 6 mm lower corner radius, 2 mm upper corner radius, 82.6 × 88 mm panel from y −74.5 to +13.5 mm, 1.2 mm backing, and a separate 0.42 mm molded edge fillet around the panel faces. The new fillet is actual mesh geometry, not a shading effect. These values are image-scaled estimates, not directly dimensioned production values. The user-measured 2 mm housing wall remains the wall datum. See [the required rear-shell checklist](../../../../outputs/pocket-fusion/REAR-SHELL-REFERENCE-CHECKLIST.md) and [dated review log](../../../../outputs/pocket-fusion/REAR-SHELL-REVIEW-LOG.md) for mandatory left/right side, rear, top and bottom checks. Current upper-side comparison remains pending because the web microSD feature and Fusion side capture do not agree.

Automated checks now verify that the rear housing continues above the partial panel, the panel is shallow in side profile, upper and lower side rays hit the correct parts, and the lower panel stays within its rear datum. The old `add-battery-shell.py` command delegates to the current geometry builder to prevent restoring the obsolete full-height panel.

## Guide-DXF side-profile correction (18 October 2026)

The Analogue guide side DXFs are the geometry authority for side shape; Fusion captures are secondary checks only. The left and right 470-point rear contours agree within 0.03 mm. The web rear shell now ends at the traced upper return (about 20.6 mm at the inner shelf and 18.1 mm at the deepest back edge), instead of carrying full rear depth to the top. The removable battery cover now follows the DXF lower return from (height −68.697, depth −10.998) to (height −73.493, depth −6.202) mm, modeled as subdivided mesh geometry. The tiny 0.42 mm perimeter bevel remains a separate detail. See `outputs/pocket-fusion/REAR-SHELL-REFERENCE-CHECKLIST.md` and `REAR-SHELL-REVIEW-LOG.md` for source-driven checks and the remaining rear-plan radius estimates.

## Fusion six-view refresh (18 October 2026)

The web model has been refreshed from a staged export of the current Fusion design. The review compares matched Front, Rear, Left, Right, Top and Bottom orthographic views; see `outputs/pocket-fusion/systematic-review-2026-10-18.md` in the project workspace for the itemized results and unresolved discrepancies. Fusion-exported housing, carrier, side controls, rear screws, button caps, D-pad, shoulders and connector inserts are used as mesh geometry while Three.js keeps the controls independently animated.

The visual comparison still flags the active screen as apparently too large in the web front view relative to Fusion's bezel, despite the active surface's 67.82312 × 61.04990 mm parameter dimensions. Resolve this at the loaded scene/occlusion level before changing the source dimensions. The right-side microSD slot remains in the web model but is absent from the current Fusion right view. The itemized review also records the remaining PCB and internal-clearance estimates. The model remains intended for web visualization, not manufacturing.
