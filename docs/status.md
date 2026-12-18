# Status

Updated at the end of every round, so that a new session can pick up the work.

## Now

- Working on Part 1 of the tech rebuild (`docs/plan/tech-rebuild.md`).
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
- Next: S, the shared interfaces: the look interface and the frame-list interface, each with one
  sample and a test. The lane split that follows needs Rob's agreement.
- Seen once in F5, in seven browser runs: the rotation-2 pictures differed from the baseline
  (thousands of pixels, by up to 48 of 255) while every digest matched, and the same code passed
  on the next run. The cause isn't known; with the state identical, it is in the drawing, most
  likely the GPU anti-aliasing an edge differently. If it happens again, run the test again before
  looking for a change in the code.
- Commands on Rob's laptop: Autopilot isn't available in Code there, and every command run through
  the agent's PowerShell tool asks Rob first ("allow once" only). Commands run in the session's
  visible terminal panel are allowed for the project, so routine work (checks, tests, commits)
  goes there; pushes are still asked for first. Helper agents' commands ask too, so command-heavy
  work isn't delegated.
- Suggestion for Rob: the published site works over HTTPS, so "Enforce HTTPS" can be switched on
  in the repository's Pages settings; the github.io address redirects to the plain HTTP one today.

## Known behavior the harness records (to be fixed by plan, not by accident)

- Reopening a save runs one simulation tick with no time played: in the budget town the tick goes
  from 480 to 481. A save made on the last tick of a month would close the month, and charge it in
  Budget mode, on loading (fix in F8). The shell's `loadGame` runs that tick; the town's own
  `fromSave` loads exactly, and the fast tests check that.
- Undo and redo put back the whole map and the funds as they were before the action, so undoing
  also takes back the net of any month closed since (fix in F9, which undoes only the action).

## Seeded randomness (F6)

- Each town has separate streams for occupancy, traffic, fires, events and planted trees. The same
  city options, actions and time steps repeat in Node without seeding `Math.random`. The browser
  baseline changes because the town no longer shares a sequence with sounds and particles. Run
  `npm run golden` on the F6 revision for its local pictures.
- Saves carry the stream positions in `rng`; a save without them starts from the map seed.
  Undo doesn't rewind the streams. The load tick and missing active fires still belong to F8.
- `town.rng.sheepTrade(tile, tradeNumber)` returns a fresh generator for that trade. Use the
  farm's origin tile, not its building ID. No trading rules or artwork are included.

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

- None.
