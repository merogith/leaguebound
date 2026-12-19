# Local prototype asset provenance

These are fan reference candidates downloaded for the local Leaguebound prototype on 23 October 2026. This file is a provenance record, not permission to redistribute Pokémon artwork or models. Pokémon characters and associated media belong to their respective owners. Repository code licenses do not themselves grant rights to those media assets.

## Preserved v0.5 models

- 32 regular forms: [06wj/pokemon](https://github.com/06wj/pokemon/tree/00d96f7f18894055e7f1db44fa0df6462e5e4c8a), revision `00d96f7f18894055e7f1db44fa0df6462e5e4c8a`. Its README explicitly separates Pokémon asset rights from repository code rights. Original, self-contained GLB bytes are retained.
- Magnezone and the Mega Charizard X candidate: [pokemon-party/3d-pokemon](https://github.com/pokemon-party/3d-pokemon/tree/429de1288cea0d43f5b4f56305d2276e94239d65), revision `429de1288cea0d43f5b4f56305d2276e94239d65`. Per-model creator/source mapping was empty at that revision; additional origin verification is unresolved. These models use `KHR_draco_mesh_compression` and `EXT_texture_webp` and contain no animation clips. The Mega candidate's source path is `models/opt/x/6.glb`.

All 34 GLBs were checked for magic/version, complete declared byte length, complete chunk boundaries, embedded-buffer lengths, and external resource references. The complete files total **138,927,340 bytes**. This validates file structure; it does not establish animation playback, rendering quality or rights clearance.

## Preserved v0.5 portraits

34 regular/form portraits and shiny Pikachu: [PokeAPI/sprites](https://github.com/PokeAPI/sprites/tree/97a7832d307311c0e1c6ea9035308bf80cc94f81), revision `97a7832d307311c0e1c6ea9035308bf80cc94f81`, `sprites/pokemon/other/official-artwork/`. They total **5,141,374 bytes**. Source PNG bytes are retained. PokeAPI is the source repository; it is not credited as the original artist or the owner of Pokémon intellectual property.

## Machine-readable record

`manifest.json` records every local URL, source URL/revision, SHA-256, byte length, model clip names, required glTF extensions and terms status. `/assets/pokemon/<species>.glb` and `/assets/portraits/<species>.png` are the runtime paths. The shiny Pikachu portrait is `/assets/portraits/pikachu-shiny.png`.

Files retain the status `candidate-only-unresolved-media-rights`. The acquisition script is `scripts/assets-download.py`; it downloads only the pinned audit sources and does not execute third-party repository code.

## Runtime, fonts and original work

Three.js, React, React DOM and noble-hashes licenses are included in assets/licenses. The bundled Draco decoder is from the Three.js distribution and uses Apache 2.0; see draco/README.md and licenses/Apache-2.0.txt. Local Barlow Condensed and DM Sans font provenance and OFL text are in assets/fonts. The arena, interface, WebAudio music/cues and supplemental skeletal/morph animation were authored for this build. Supplemental animation does not change ownership of the underlying character models.

## v0.6 local additions

The expanded source inventory contains 984 exact model entries (779387132 bytes) and 1040 portrait entries (134898338 bytes). This includes 970 base-species models and all 1,025 base-species portraits; the remaining entries cover enabled battle forms and the existing cosmetic portrait sample. Downloaded model coverage is separate from the 350 enabled base-species kits. The same two pinned model repositories and pinned PokeAPI portrait repository above supply these additions; each file has its own URL, hash and structural verification in manifest.json.

All clips and authored supplemental body motions must be checked in the real renderer. Source files with no clips are labeled as such; supplemental motion is not represented as source skeletal animation. National-catalogue import failures are retained in the manifest. The expanded import scripts are scripts/fetch-fossil-assets.py and scripts/fetch-national-portraits.py.
