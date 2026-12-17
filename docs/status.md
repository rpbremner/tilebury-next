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
- Next: F3, automatic publishing (`.github/workflows/publish.yml`, written). Waiting for Rob to
  create `rpbremner/tilebury-next` and set its Pages source to "GitHub Actions"; then this
  branch is pushed there as `main`.
- In progress: the characterization runs aren't fully repeatable yet. Two runs of the same code
  once ended the sandbox town at 885 and 943 residents. Being traced frame by frame.

## Known behavior the harness records (to be fixed by plan, not by accident)

- Reopening a save runs one simulation tick: in the budget town the tick goes from 479 to 480, the
  month closes and the funds change with no time played (fix in F8).

## Decisions

- December 17, 2026: Rob approved the tech rebuild approach in `docs/plan/tech-rebuild.md`. Old
  saves don't need to keep loading and the game doesn't need to open from disk; touch on phones
  stays.
- December 17, 2026: the rebuild lives in a new repository, `rpbremner/tilebury-next`, published at
  https://rpbremner.github.io/tilebury-next/, so that the original (`rpbremner/tilebury`) is
  preserved. The two share the site's browser storage, so this version uses storage keys of its
  own (`tilebury-next.save.v1`, `tilebury-next.settings.v1`) and starts with a fresh city.

## Open questions for Rob

- None.
