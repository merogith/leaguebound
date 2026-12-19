# Leaguebound

[Play Leaguebound in your browser](https://merogith.github.io/leaguebound/)

A fan-made 3D Pokémon auto battler. Draft a team from a shared shop, collect three copies to upgrade a partner, and position your team for automatic battles against seven rival trainers.

**v0.6.0-alpha.3** includes 936 playable base species and 14 extra battle forms. The National catalogue lists 1,025 species. The remaining 89 are unavailable for play.

## Getting started

Choose League to draft from 64 families, Journey to collect partners and earn badges, or Training to try a team without spending anything. Hover a shop offer for range, abilities, evolution and cost. Search for Support in the shared pool to see utility builds.

| Control | Action |
| --- | --- |
| 1–5 | Buy from a shop slot |
| L | Lock or unlock the shop |
| W | Deploy or reserve the selected partner |
| E | Sell the selected partner |
| R / X / B | Reroll, train or open the bag |
| Space | Pause or resume |

Drag to swap positions. Select a partner to change its ability, signature move or held item. Only distinct deployed families contribute to alliances. You can choose one team power after round 10.

The alpha runs locally in the browser. Saves are stored on that browser and origin. Online multiplayer and trading are disabled.

## Build from source

Use Node.js 24 and the pnpm version pinned in package.json. The repository includes the playable media.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm check:tools
pnpm build
pnpm preview
```

After building, open the URL printed by the local server. On Windows, StartGame.cmd also starts the built game. To package a project-relative site, run `node scripts/package-pages.mjs` after the build. The last line names a fresh static directory. The [gh-pages branch](https://github.com/merogith/leaguebound/tree/gh-pages) contains the published build.

## Credits and status

This is an unofficial fan project. Pokémon and the character media belong to their respective owners. See [asset credits](public/assets/credits.md), the [provenance manifest](public/assets/manifest.json) and [third-party licenses](public/assets/licenses). No rights to third-party media are granted by this repository.

The current rules have been checked with 140 automated tests, 25 seeded Leagues and a fresh simulated Journey. The full National release, final balance run and human onboarding checks are still in progress.
