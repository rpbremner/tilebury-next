# Status

Updated at the end of every round, so that a new session can pick up the work.

## Now

- Working on Part 1 of the tech rebuild (`docs/plan/tech-rebuild.md`).
- Done:
  - F1, the plan and rules in the repository.
  - F2, the characterization harness (`npm run test:browser`, `npm run golden`) and the
    benchmarks (`bench/`, starting figures in `bench/baseline-large.json`).
  - A check that no local paths are committed (`npm run check:paths`; with a range before a push).
  - Storage keys of this version's own, so that it never touches the original game's city.
- Next: F3, automatic publishing (`.github/workflows/publish.yml`, written). `rpbremner/tilebury-next`
  exists with its Pages source set to "GitHub Actions"; this branch is pushed there as `main`.
- Fixed: the characterization runs weren't fully repeatable. The game times its first frame from
  when it started, and loading took a few milliseconds of fake time, more or less from run to run,
  which shifted simulation ticks by a frame; the harness now makes the first frame 16 ms like the
  rest. `node tests/browser/repeat.ts` checks this frame by frame.

## Known behavior the harness records (to be fixed by plan, not by accident)

- Reopening a save runs one simulation tick with no time played: in the budget town the tick goes
  from 480 to 481. A save made on the last tick of a month would close the month, and charge it in
  Budget mode, on loading (fix in F8).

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

## Open questions for Rob

- None.
