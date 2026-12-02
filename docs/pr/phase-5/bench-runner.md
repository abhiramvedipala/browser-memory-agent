# Benchmark runner and bench smoke

Branch: `phase-5/bench-runner` into `main`.

## Summary
npm run bench runs every strategy, level, benchmark seed, single operator and a denial pass into resumable JSON lines on two browser contexts; npm run bench:smoke replaces the echo stub in check.sh and CI and fails on any unapproved POST or non-local request.

## How it was tested
bash scripts/check.sh, including new tests for the plan, job scoring and resume, and the real bench smoke (19 runs, 18 s locally).

## Numbers produced
Smoke only: 19 runs, 0 unapproved POSTs, 0 non-local requests.

Closes #13
