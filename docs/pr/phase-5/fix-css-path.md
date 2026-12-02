# Recorded CSS paths are unique, so css-only passes unmutated pages

Branch: `phase-5/fix-css-path` into `main`.

## Summary
The recorded CSS path now climbs until it matches one element; golden flows re-recorded and thresholds re-tuned on seeds 0-2. Found by the first full benchmark run, where css-only reached only 85% with no mutation.

## How it was tested
New test replaying all 20 golden flows with css-only on unmutated pages (failed on 3 docs flows before the fix), npm run record:golden, npm run tune, bash scripts/check.sh.

## Numbers produced
MiniLM thresholds on seeds 0-2: minScore 0.59, minMargin 0.115 (92 of 353 present-target hard steps accepted, 0 wrong).

Closes #15
