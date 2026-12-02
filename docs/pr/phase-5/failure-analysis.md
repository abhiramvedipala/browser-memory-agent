# Failure analysis: five real failed or refused replays

Branch: `phase-5/failure-analysis` into `main`.

## Summary
docs/failures.md analyses five seeded cases from the benchmark with screenshots and scores, reproducible with npm run failures; both wrong-element actions of the full chain come from its css verification step.

## How it was tested
npm run failures; bash scripts/check.sh.

## Numbers produced
Synonym-only runs: css-only 60 of 60, semantic-minilm 11 of 60. Both wrong-element replays of semantic-minilm came through the css stage.

Closes #21
