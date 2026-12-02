# From-scratch LLM agent baseline with step and token limits

Branch: `phase-4/from-scratch-agent` into `main`.

## Summary
Memory-less LLM agent with snapshot, click, fill, select and press tools in the same guarded context, 25-turn and 80k-token limits, the same approval gate as replay, and only the newest snapshot kept in history.

## How it was tested
bash scripts/check.sh: lint, types and tests, including a scripted fake model that completes a real flow by its server-side check. No live model calls and no recorded fixtures yet, so its benchmark rows stay pending.

## Numbers produced
None.

Closes #9
