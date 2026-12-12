# 3D model ownership and download audit — December 10, 2026

Covers all 79 entries in [`tools/model-collection/models.json`](../tools/model-collection/models.json). Before this audit, 62 entries offered a download (34 with an STL). Now **49 offer the display GLB and 11 of those also offer an STL**.

| Download state | Count | Models (page titles) |
| --- | --- | --- |
| STL and GLB offered | 11 | Lip Balm & Pushpin Holder, Under-Desk Hook, Clothes Hanger Hook, Sticky Note Holder, Wall Can Holder, Corkboard Shelf Bracket, Canvas Corner Bracket, Stackable Drawer Divider, Toilet Seat Riser, Picture Frame Back, Triangle Brace |
| GLB only, no hold | 21 | Vic, Vic — Animation Set, Alien, Tall Alien, Mantell, Capped Game Character, Low-Poly Player, Growing Glowing Cubes, Rigid-Body Bowl, Collision Test, Big Bang Sequence, Knight Game Piece, Slingshot, Theater Name Marquee, Dome Pod, Carbon Atom, Earth History Pyramid, Long-Neck Dinosaur, Ediacaran Fronds, Particle Zoo, Science History Pyramid |
| STL withheld for units or geometry, GLB kept | 17 | Standard Model Disc, Up & Down Quark Tokens, Strange & Charm Quark Tokens, Quark Token Set, Hadean Eon Tile, Triceratops Token, Mitochondria Ancestor Token, Hexagon Science Tokens, Monitor Accessory Hook, Marble Run Holder, Honeycomb Pen Cup, Wall Hook Set, Desk Pen Organizer, Locker Cubby Insert, Table Leg Extender, 3/8" Adapter Ring, Riser Feet |
| All downloads withheld for ownership | 14 | The nine catalog "pending review" entries (Robot, Main Character, Grumpy Old Man, Mansion, Mushrooms, Belt Holder, Under-desk Drawer, Arduino Case, Keyboard Riser); Purse Holder (withdrawn December 9); Robot (Remake) and Mega Controller Case (Remake), derived from pending entries; Sword (tutorial-derived); Evolution Mold (Arial Narrow lettering) |

The remaining 17 catalog entries never offered downloads (not published, image-only or already withdrawn).

Every model stays viewable: the page still shows its render, card loop and interactive viewer. All published GLBs embed **no images or textures** and carry only the Blender exporter tag, so no third-party texture is redistributed by any GLB. The viewer necessarily loads the display GLB, so a determined visitor can still fetch it from the network panel. Withholding removes the offer, not the file.

Holds live in each catalog entry as `page.download_hold` (`formats`, `reason`, `since`). `page.downloads` keeps the intended formats, so lifting a hold is one deletion. `stage_portfolio.py` offers only `downloads` minus held formats and appends a short visitor-facing note. Both catalogs were updated: this repository's copy and the archive's `catalog/models.json`, which staging reads (the archive copy before this change is `catalog/models.before-2026-12-10.json`). The December 9 Purse Holder withdrawal had only been made in the repository copy, so a re-stage would have restored its downloads. `tests_python/test_model_downloads.py` now fails if a page offers a held format, a pending-review model offers anything, a held model lacks the note, or an offered STL is flat, under 10 mm across or has open edges.

## December 11 follow-up

The local 3D archive has a private per-model release review and two millimetre STL
candidates. The Standard Model Disc uses an exact union of two intersecting
shells. Its exterior bounds are unchanged at 199.87 × 199.87 × 16.42 mm. Riser Feet
measure 67.69 × 67.69 × 28.72 mm from the saved metric scene. Both are bed-aligned,
single-shell meshes with consistent winding and zero measured open edges,
non-manifold edges, degenerate triangles or non-adjacent triangle intersections.
Print fit and licensing remain open.

The current local Triceratops Token STL is 0.002591 m thick and has open edges. That
observed revision supersedes the earlier flat-export observation for the local
archive. The holds and public download catalog stayed in effect.

## Method

- **Provenance:** every `.blend` source was opened headless in Blender 5.3 (`--factory-startup --disable-autoexec`, never saved). The scan recorded linked libraries, marked assets, image paths, fonts, text blocks, object, material, node-group, collection and action names, armature bone names (looking for Mixamo's `mixamorig` prefix) and custom properties. Names were matched against known stock sources (Mixamo, Thingiverse, Sketchfab, Poly Haven, BlenderKit, tutorials, "remix", "_V1" suffixes). Source folders were checked for README, license, URL and attribution files. The `_Third-Party Assets/` folder (Blender asset library, downloaded models, geometry-node demos, Mixamo Xbot, Thingiverse 1997048) is not used by any published entry.
- **Downloads:** every published GLB, STL and zip was parsed: glTF nodes, embedded images, animations, skins, morph targets and asset metadata, plus STL header, triangle count, bounding extent, open (boundary) edges, non-manifold edges and degenerate triangles after welding at 0.1 µm.
- **Units:** STL has no unit; slicers read millimetres. Most withheld STLs come from Blender scenes set to metres, so their STLs are tens of microns across in a slicer (for example the Standard Model disc is 0.2 × 0.2 × 0.02). Three (Arduino Case, Monitor Hook, Table-leg Extender) are implausible at either scale, and Honeycomb Cup is 200 × 200 × 309. Without a known physical dimension per part, the correct scale cannot be established from the files, so these STLs were withheld instead of rescaled. The eleven kept STLs come from millimetre scenes (or are millimetre STL sources) and their extents match the described objects (for example the can holder is 76 × 76 × 87 mm).
- **Labels:** "animated" download labels, card one-liners ("9 animations") and listed clips match the clips in every GLB. No static model is labelled animated or the reverse.
- **Not verified here:** physical printability. No print logs exist (see [CURATION](../tools/model-collection/CURATION.md)); "Printable" means a closed millimetre STL, not a tested print. Canvas Corner (36), Picture Back (30), Desk Hook (4), Clothes Hanger (2) and Wall Can Holder (0) have small non-manifold counts from touching shells, which slicers merge.

## Licensing proposal (not published)

No download currently states a license, so the default is all rights reserved: visitors may view and download, but have no stated right to redistribute or remix. Do not add a license until you approve one. Proposal for models you confirm are entirely your own:

- **Printable designs (the 11 STLs):** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It's the common default on Printables and Thingiverse, permits remixes and prints, and requires credit. Choose **CC BY-NC 4.0** instead if you want to keep commercial selling of prints to yourself.
- **Characters and display GLBs:** CC BY-NC 4.0, or keep all rights reserved for characters you may use in games.
- **Remakes by Claude:** same license as their originals once those are confirmed.
- Never put a blanket license on the archive. Third-party, tutorial and remix material keeps its own terms; Drawer Divider fits the Verris box (CC BY) but is a separate original part.

To apply one: add a `license` value to each confirmed entry in both catalogs, add a visible license line to the download resources in `stage_portfolio.py`, re-stage, and add a test that every offered download names a license.

## Owner decisions to lift holds

1. **Ownership:** for each of the 14 ownership holds, confirm "entirely mine" (set `ownership: "original"`, delete `download_hold`) or keep withheld. Sword: check the tutorial's terms. Evolution Mold: re-set the lettering in a font you are licensed to use (or confirm the license), then re-export.
2. **Units:** for each metre-scale printable, give one real dimension (for example "the token is 40 mm across"), then re-export with `stl_export` scale so the STL is in millimetres. `prepare_previews.py --id <id>` regenerates the print file, and the test enforces the result.
3. **Geometry:** Adapter Ring (degenerate triangles), Hadean Tile, Pen Organizer and the tokens with open edges need a mesh repair (Blender 3D-Print Toolbox → Make Manifold) before re-export. Triceratops Token exported with zero thickness.

## All 79 entries

| Model | Page / catalog publication | Catalog ownership | Provenance evidence (December 10 scan) | Downloads offered now | Hold reason | Published STL check |
|---|---|---|---|---|---|---|
| 3/8" Adapter Ring (`adapter-ring`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL geometry: 11,060 of 14,916 triangles are degenerate and 2,212 edges are non-manifold. | 28.99 × 28.3 × 5.99 units; open edges 0, non-manifold 2212 |
| Alien (`alien`) | on page; preview | unreviewed | Rigify-style rig; owner's reference drawings. | GLB |  |  |
| Arduino Case (`arduino-case`) | on page; preview-only-pending-review | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review; STL is also not in millimetres (0.59 x 1.09 x 0.16 units). | 0.59 × 1.09 × 0.16 units; open edges 0, non-manifold 0 |
| Carbon Atom (`atom`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Belt Holder (`belt-holder`) | on page; preview-only-pending-review | unreviewed | STL source; no Blender scene to inspect. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. | 4.62 × 2.25 × 3.42 units; open edges 0, non-manifold 0 |
| Big Bang Sequence (`big-bang`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated geometry) |  |  |
| Bouncy Balls (`bouncy-balls`) | on page; preview | unreviewed | STL source; no Blender scene to inspect. | — |  |  |
| Wall Can Holder (`can-holder`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 76.23 × 76 × 87.18 units; open edges 0, non-manifold 0 |
| Canvas Corner Bracket (`canvas-corner`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 152.83 × 148 × 29 units; open edges 0, non-manifold 36 |
| Lip Balm & Pushpin Holder (`chapstick-holder`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 36.65 × 17.99 × 20.23 units; open edges 0, non-manifold 0 |
| Clothes Hanger Hook (`clothes-hanger`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 20 × 37 × 66.43 units; open edges 0, non-manifold 2 |
| Collision Test (`collision-test`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated) |  |  |
| Corkboard Shelf Bracket (`corkboard-holder`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 90 × 51 × 14.15 units; open edges 0, non-manifold 0 |
| Under-Desk Hook (`desk-hook`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 35 × 92.32 × 85.02 units; open edges 0, non-manifold 4 |
| Dome Pod (`dome-pod`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Stackable Drawer Divider (`drawer-divider`) | on page; preview | unreviewed | Sized for a stackable drawer; the Verris box (Thingiverse 1997048, CC BY) sits in _Third-Party Assets. The divider itself is a simple original plate. | STL, GLB |  | 42.8 × 32.62 × 0.8 units; open edges 0, non-manifold 0 |
| Earth History Pyramid (`earth-history-pyramid`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Ediacaran Fronds (`ediacaran-fronds`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated) |  |  |
| Evolution Circle Mold (`evolution-mold`) | on page; preview | unreviewed | Lettering set in Arial Narrow from an unofficial font download. | — | Ownership or redistribution rights not established: lettering uses an Arial Narrow font file downloaded from an unofficial source; STL is also in metres (0.04 x 0.04 x 0.01). | 0.04 × 0.04 × 0.01 units; open edges 0, non-manifold 628 |
| Growing Glowing Cubes (`glowing-cubes`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated) |  |  |
| Tall Alien (`grey-alien`) | on page; preview | unreviewed | Rigify metarig; owner's reference drawings. | GLB |  |  |
| Grumpy Old Man (`grumpy-old-man`) | on page; preview-only-pending-review | unreviewed | Only Blender's built-in brush library is linked. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. |  |
| Hadean Eon Tile (`hadean-tile`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL not printable as is: 322 open edges; units unverified (scene in metres, 11 x 11 x 4.98 units). | 11.02 × 11 × 4.98 units; open edges 322, non-manifold 0 |
| Head Sculpt Study (`head-study`) | on page; preview | unreviewed | Only Blender's built-in brush library is linked. | — |  |  |
| Strange & Charm Quark Tokens (`heavy-quarks`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, so the file is 0.12 x 0.05 x 0.04 units (a slicer reads millimetres); 26 open edges. | 0.12 × 0.04 × 0.05 units; open edges 26, non-manifold 345 |
| Hexagon Science Tokens (`hex-tokens`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.24 x 0.14 x 0.02 units; 8 open edges. | 0.24 × 0.14 × 0.02 units; open edges 8, non-manifold 274 |
| Honeycomb Pen Cup (`honeycomb-cup`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units unverified: scene in metres but the file is 200 x 200 x 309 units, implausible for a pen cup at either scale. |  |
| iPad Wall Mount — Remix (`ipad-wall-mount`) | on page; preview | unreviewed | Labelled a remix in its source. | — |  |  |
| Keyboard Riser (`keyboard-riser`) | on page; preview-only-pending-review | unreviewed | STL source; no Blender scene to inspect. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. | 175.49 × 203.94 × 15.09 units; open edges 0, non-manifold 0 |
| Locker Cubby Insert (`locker-cubbies`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units unverified: scene in metres, file is 16.25 x 18.27 x 7.24 units. | 16.25 × 7.24 × 18.27 units; open edges 0, non-manifold 7 |
| Long-Neck Dinosaur (`long-neck`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated) |  |  |
| Low-Poly Player (`low-poly-player`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated) |  |  |
| Main Character (`main-character`) | on page; preview-only-pending-review | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. |  |
| Mansion Study (`mansion`) | on page; preview-only-pending-review | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. |  |
| Mantell (`mantell`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Marble Run Holder (`marble-holder`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.03 x 0.14 x 0.10 units; 4,890 non-manifold edges. | 0.03 × 0.14 × 0.1 units; open edges 0, non-manifold 4890 |
| Arduino Mega Controller Case (`mega-case-remake-exploded`) | on page; not-published | remake-by-claude | No third-party markers found in objects, materials, images, libraries or fonts. | — | Ownership or redistribution rights not established: remake of Arduino Case, which is pending review. |  |
| Microscope Holder (`microscope-holder`) | on page; preview-only-pending-review | unreviewed | Contains `czfa_flexframe_mount…` object (third-party mount). | — |  |  |
| Mitochondria Ancestor Token (`mitochondria-token`) | on page; preview | unreviewed | References a reference image from Downloads (not exported). | GLB | STL units: scene in metres, file is 0.04 x 0.04 x 0.01 units; 11 open edges. | 0.04 × 0.04 × 0.01 units; open edges 11, non-manifold 6675 |
| Monitor Accessory Hook (`monitor-hook`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units unverified: scene in metres, file is 0.43 x 2.48 x 1.05 units, implausible at either scale. | 0.43 × 2.48 × 1.05 units; open edges 0, non-manifold 0 |
| Mushroom Study (`mushrooms`) | on page; preview-only-pending-review | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. |  |
| Theater Name Marquee (`name-marquee`) | on page; preview | unreviewed | Lettering spells the owner's public name. | GLB |  |  |
| Particle Zoo (`particle-zoo`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Knight Game Piece (`pawn`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Desk Pen Organizer (`pen-organizer`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL not watertight: 15 open edges. |  |
| Picture Frame Back (`picture-back`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 105.33 × 38.08 × 3.3 units; open edges 0, non-manifold 30 |
| Sticky Note Holder (`postit-holder`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 100 × 64.49 × 125 units; open edges 0, non-manifold 0 |
| Purse Holder (`purse-holder`) | on page; preview-only-pending-review | unreviewed | Contains `GeometricWallHook_V1` objects of unconfirmed origin. | — | Ownership or redistribution rights not established: source contains GeometricWallHook_V1 objects of unconfirmed origin. |  |
| Quark Token Set (`quark-set`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.08 x 0.07 x 0.01 units; 24 open edges. | 0.08 × 0.07 × 0.01 units; open edges 24, non-manifold 5605 |
| Richard Owen Caricature (`richard-owen`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Rigid-Body Bowl (`rigid-body-bowl`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB (animated) |  |  |
| Riser Feet (`riser-feet`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.07 x 0.07 x 0.03 units. | 0.07 × 0.07 × 0.03 units; open edges 0, non-manifold 0 |
| Robot (`robot`) | on page; preview-only-pending-review | unreviewed | Own rig (27 bones, no Mixamo bones); references a reference PNG from Downloads (not exported). | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. |  |
| Robot Remake (`robot-remake`) | on page; not-published | remake-by-claude | No third-party markers found in objects, materials, images, libraries or fonts. | — | Ownership or redistribution rights not established: remake of Robot, which is pending review. |  |
| Science History Pyramid (`science-pyramid`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Sensor Drawer (`sensor-holder`) | on page; preview-only-pending-review | unreviewed | STL source; no Blender scene to inspect. | — |  |  |
| Slingshot (`slingshot`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB |  |  |
| Standard Model Disc (`standard-model-disc`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.2 x 0.2 x 0.02 units. | 0.2 × 0.2 × 0.02 units; open edges 0, non-manifold 0 |
| Longsword (`sword`) | on page; preview | unreviewed | Tutorial follow-along; BlenderFastTrack_Sword textures and starter-kit HDRI (not exported in the GLB). | — | Ownership or redistribution rights not established: made from a tutorial; the source uses the BlenderFastTrack_Sword tutorial textures and a starter-kit HDRI. |  |
| Table Leg Extender (`table-leg-extender`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units unverified: scene in metres, file is 0.55 x 0.55 x 1.64 units, implausible at either scale. | 0.55 × 0.55 × 1.64 units; open edges 0, non-manifold 0 |
| Terror Bird (`terror-bird`) | on page; preview-only-pending-review | unreviewed | References an image from Downloads. | — |  |  |
| Toilet Seat Riser (`toilet-seat-riser`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 20 × 50 × 14 units; open edges 0, non-manifold 0 |
| Triangle Brace (`triangle-brace`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | STL, GLB |  | 48.99 × 48.15 × 42.08 units; open edges 0, non-manifold 0 |
| Triceratops Token (`triceratops-token`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL not printable: the exported token has zero thickness (0.03 x 0.03 x 0.0 units). | 0.03 × 0.03 × 0 units; open edges 8, non-manifold 1007 |
| Under Desk Drawer — Small (`under-desk-drawer`) | on page; preview-only-pending-review | unreviewed | STL source; no Blender scene to inspect. | — | Ownership or redistribution rights not established: catalog publication is preview-only-pending-review. |  |
| Capped Game Character (`unity-character`) | on page; preview | unreviewed | Vic's Unity version; Rigify rig generated in Blender. | GLB (animated) |  |  |
| Up & Down Quark Tokens (`up-down-quarks`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.13 x 0.04 x 0.06 units. | 0.13 × 0.04 × 0.06 units; open edges 0, non-manifold 200 |
| Vic (`vic`) | on page; preview | original-concept-art-in-folder | Concept art in folder; background plane uses a planet texture (Makemake), not exported. | GLB |  |  |
| Vic — Animation Set (`vic-animation-set`) | on page; preview | unreviewed | Own 14-bone rig; reference image only. | GLB (animated) |  |  |
| Wall Hook Set (`wall-hooks`) | on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | GLB | STL units: scene in metres, file is 0.18 x 0.04 x 0.14 units. | 0.18 × 0.04 × 0.14 units; open edges 0, non-manifold 341 |
| Whiteboard Easel Support (`whiteboard-easel`) | on page; preview-only-pending-review | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Boson Plaque (`bosons`) | not on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Displaced Planet (`displaced-planet`) | not on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Arduino Mega Controller Case (remake by Claude) (`mega-case-remake`) | not on page; not-published | remake-by-claude | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Pebble Scatter (`pebble-scatter`) | not on page; preview | unreviewed | Only Blender's built-in brush library is linked. | — |  |  |
| Plinko Board (`plinko`) | not on page; preview | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Robot remake, animation clip (`robot-remake-anim`) | not on page; not-published | remake-by-claude | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
| Standard Model of Particle Physics (`standard-model`) | not on page; preview-only-pending-review | unreviewed | References a Standard Model diagram image from Downloads. | — |  |  |
| Triceratops (`triceratops`) | not on page; preview-only-pending-review | unreviewed | No third-party markers found in objects, materials, images, libraries or fonts. | — |  |  |
