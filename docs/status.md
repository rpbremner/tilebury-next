# Status

Updated at the end of every round, so that a new session can pick up the work.

## Now

- Working on Part 1 of the tech rebuild (`docs/plan/tech-rebuild.md`).
- Done:
  - F1, the plan and rules in the repository.
  - F2, the characterization harness (`npm run test:browser`, `npm run golden`) and the
    benchmarks (`bench/`, starting figures in `bench/baseline-large.json`).
- Next: F3, automatic publishing (`.github/workflows/publish.yml`, written). Needs the Pages
  source switched to "GitHub Actions" before it is pushed.

## Known behavior the harness records (to be fixed by plan, not by accident)

- Reopening a save runs one simulation tick: in the budget town the tick goes from 479 to 480, the
  month closes and the funds change with no time played (fix in F8).

## Decisions

- December 17, 2026: Rob approved the tech rebuild approach in `docs/plan/tech-rebuild.md`. Old
  saves don't need to keep loading and the game doesn't need to open from disk; touch on phones
  stays.

## Open questions for Rob

- None.
