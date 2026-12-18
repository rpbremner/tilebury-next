# Status

Updated at the end of every round, so that a new session can pick up the work.

## Now

- The foundation and renderer now have separate rounds (`docs/plan/tech-rebuild.md`).
- Done:
  - F1, the plan and rules in the repository.
  - F2, the characterization harness (`npm run test:browser`, `npm run golden`) and the
    benchmarks (`bench/`, starting figures in `bench/baseline-large.json`). Runs repeat exactly
    (`node tests/browser/repeat.ts` checks this frame by frame), in Edge and in Chromium.
  - A check that no local paths are committed (`npm run check:paths`; with a range before a push).
  - Storage keys of this version's own, so that it never touches the original game's city.
  - F3, automatic publishing: `rpbremner/tilebury-next` runs `.github/workflows/publish.yml` on
    every push and publishes `main` to https://tilebury.robbremner.com/ when the tests pass.
  - F4, ES modules: the game is modules in `src/`, bundled by esbuild into `dist/` with
    `public/`; `npm run dev` serves it with live reload; `npm run typecheck` runs in CI. Same
    digests and pictures as the classic scripts, and none of the game's names in the global scope.
  - F5, the browser-free core and the fast tests. The source is in `src/core/` (the town, without
    a browser), `src/view/` and `src/ui/`. The town (`src/core/town.ts`: state, tools, update,
    month close, saved form) runs in Node and reports what happens as events, which the shell in
    `src/main.js` turns into toasts, sounds and particles. `npm test` (about a second, in CI) runs
    Budget towns across December with the rules and the balance of the funds checked after every
    step, a run with the browser's storage blocked, a save round trip, the order of the tools'
    events, and the core-import check. Free Bulldoze works in debt. Same digests and pictures as F4.
  - S, the shared interfaces (below). Same digests and pictures as F5. Speed on Rob's laptop,
    measured back to back with the commit before S (`bench/compare.ts`): nothing more than 10%
    worse except the longest script frame while turning the whole map (81 to 97 ms), a figure that
    varies from run to run (80 ms in S's first run). Against `bench/baseline-large.json` (F2),
    `compare.ts` flagged twelve figures, among them the simulation step and saving, which S doesn't
    touch: the laptop's figures vary that much between sessions, so compare runs made back to back.
    To bench an older commit, build it in a worktree of its own and set `TILEBURY_SITE` to its
    `dist/` (the result then names the checkout's commit, not the one built).
  - G1, the complete canvas scene list, on the renderer branch from S (`7008bc7`). The game
    still uses canvas. No gameplay, artwork or baseline changes.
- Next for the renderer: G2, WebGL2 sprites behind a switch. Use the same records and compare
  with canvas in the same run. Keep ground, previews and other overlays on canvas for now.
- Seen twice, in F5 (one of seven browser runs) and in S (one of five): in one run, the rotation-2
  pictures differed from the baseline while every digest matched, and the same code passed on the
  next run. In S all three rotation-2 pictures differed (day, dusk and night: 3,000 to 6,000
  pixels, by up to 48 of 255) and the other rotations matched. The cause isn't known; with the
  state identical, it is in the drawing, perhaps the GPU anti-aliasing edges differently. If it
  happens again, run the test again before looking for a change in the code.
- Commands on Rob's laptop: Autopilot isn't available in Code there, and every command run through
  the agent's PowerShell tool asks Rob first ("allow once" only). Commands run in the session's
  visible terminal panel are allowed for the project, so routine work (checks, tests, commits)
  goes there; pushes are still asked for first. Helper agents' commands ask too, so command-heavy
  work isn't delegated. The terminal panel sometimes drops the first character of a command sent
  to it, so commands there start with a space.
- Suggestion for Rob: the published site works over HTTPS, so "Enforce HTTPS" can be switched on
  in the repository's Pages settings; the github.io address redirects to the plain HTTP one today.

## The shared interfaces (S and G1)

- **Looks** (`src/core/look.ts`). A look is one whole number: what a drawn thing is (its family,
  type, variant, size, level, stage and facing), each field checked against its range. A sprite
  key is the look turned to the camera, with the light (day, dark, or dark with the lights on).
  Keys stay below 2^28, so V8 keeps them unboxed and a lookup allocates nothing; the family is the
  top field, so building keys can't reach those of trees, rocks and vehicles (report 02's
  collision at building type 16 is gone). Every sprite is keyed this way, and the sprite cache
  paints a sprite from its key alone. Both lanes use the layout, so changes to it go through the
  coordinator.
  - Facing f turns a model so that its side that faces north at facing 0 faces direction f
    (north -y, east +x, south +y, west -x, numbered as cars' directions are). Facing and the
    camera's rotation combine into one view, (facing + rotation) & 3, as cars' directions always
    did, so art needs nothing for facing: a sprite is painted for its view.
  - Buildings are level 1, stage 0 and facing 0 until 3.4, 3.3 and 3.7 add those fields to the
    records; `buildingLook` is where they go in. Levels count from 1, as the plan does.
  - Families 4 to 7 are free for new kinds of drawn things, and the layout has two spare bits
    before keys would reach 2^30, where V8 would stop keeping them unboxed.
  - Report 09 section 4.11 still applies to the first round that changes a building's look in
    place (a farm's stage or a building's level): shadows are baked into the ground image tiles,
    which are drawn again only where the map's tiles change, so a new look under the same building
    ID needs the snapshot that section describes.
- **The frame list** (`src/view/frame.ts`). `render.js` adds street light glows first.
  `scene.ts` then visits each diagonal from back to front: single-tile buildings and decorations,
  wide building slices, vehicles, then particles. The canvas back end consumes the list once.
  Keep that order, including ties. An anchored flame or puff goes in front of its building.
  - Sprite records include the view key, light, position, depth, opacity and vertical scale.
    Slices also carry inclusive half-tile columns. Snap shared edges to device pixels, but
    include the full sprite padding at the outside edges. `Renderer.depthAt` uses the same
    depths for picking. Effect records carry position, depth, opacity and radius.
  - The day sprite is visible below 0.999 night, the dark one above 0.001. At 0.999 and above
    buildings are fully opaque; trees and cars still use the night factor for the dark pass.
  - `src/view/sprite-cache.ts` chooses the size bucket and paints a sprite from its key with
    the original artwork in `sprites.js`. The placement preview always uses the day image.

## G1 comparison with S (December 17, 2026)

- `npm run verify` matched the town digests and all 13 pictures recorded on S. In 16 additional
  views at 1.5 device scale, all four rotations matched pixel for pixel with a growing stadium,
  a fading fire engine, anchored effects and a placement preview. No tolerance changes.
- Large-city profiles (seed 31337, Edge, default zoom): dusk ran at 15.2 fps on S then 11.6 on
  G1. In reverse order it ran at 15.4 on G1 then 12.6 on S. No comparison flag over 10% repeated
  in both pairs. The variation does not establish a speedup or a repeatable slowdown.

## Known behavior the harness records (to be fixed by plan, not by accident)

- Reopening a save runs one simulation tick with no time played: in the budget town the tick goes
  from 480 to 481. A save made on the last tick of a month would close the month, and charge it in
  Budget mode, on loading (fix in F8). The shell's `loadGame` runs that tick; the town's own
  `fromSave` loads exactly, and the fast tests check that.
- Undo and redo put back the whole map and the funds as they were before the action, so undoing
  also takes back the net of any month closed since (fix in F9, which undoes only the action).

## Decisions

- December 17, 2026: Rob approved the tech rebuild approach in `docs/plan/tech-rebuild.md`. Old
  saves don't need to keep loading and the game doesn't need to open from disk; touch on phones
  stays.
- December 17, 2026: the rebuild lives in a new repository, `rpbremner/tilebury-next`, so that the
  original (`rpbremner/tilebury`) is preserved. It is published at https://tilebury.robbremner.com/,
  the custom domain set on the repository; https://rpbremner.github.io/tilebury-next/ redirects
  there. On these addresses the two versions don't share browser storage, but this version uses
  storage keys of its own anyway (`tilebury-next.save.v1`, `tilebury-next.settings.v1`), so that
  no change of address can touch the original's city. It starts with a fresh city.
- December 17, 2026: company policy blocks the public npm registry on Rob's laptop, where npm
  installs through a company feed. The lockfile names the public registry (CI and anyone forking
  the public repository download from there; npm on the laptop swaps in the feed), and the check
  rejects internal addresses. Two published commits, 680e92f and 6a8c582, have the feed's
  addresses in their lockfiles; Rob chose to keep the published history as it is.

## Open questions for Rob

- G1 ran separately after S. The later renderer decision is whether WebGL2 should become the
  default after Rob sees it (G4). Canvas remains the fallback.
