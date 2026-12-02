# Time and cost: replay against the from-scratch agent and a human estimate

Branch: `phase-5/time-and-cost` into `main`.

## Summary
Per-flow and summary tables comparing completed replays with the from-scratch agent (pending, no model runs recorded) and a labelled keystroke-level estimate for a person.

## How it was tested
bash scripts/check.sh; npm run report.

## Numbers produced
Replay from memory: median 0.24 s per completed flow on none and medium, no model calls, 57.5% success across those two levels. Person estimate (not measured): median 16.30 s. From-scratch agent: pending.

Closes #19
