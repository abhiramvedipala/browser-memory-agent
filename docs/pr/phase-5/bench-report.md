# Benchmark report: RESULTS.md tables and charts

Branch: `phase-5/bench-report` into `main`.

## Summary
npm run report generates RESULTS.md and two SVG charts from results/bench.jsonl, states missed targets first and names every case where a baseline beats the full chain.

## How it was tested
bash scripts/check.sh; npm run report on the 2,960 committed records.

## Numbers produced
semantic-minilm at medium 15.0% (target 90%, missed); 11.7 points over css-only (target 30, missed); wrong-element rate 0.4% (target under 2%, met); 0 POSTs without approval; 0 non-local requests.

## Screenshots
![by level](https://raw.githubusercontent.com/abhiramvedipala/browser-memory-agent/phase-5/bench-report/docs/results-by-level.svg)

Closes #17
