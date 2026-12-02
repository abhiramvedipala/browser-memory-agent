# Issues

Mirror of the GitHub issues so the project reads offline. Status: open / fixed in PR #n / won't fix.

## #1 Demo server with bench state endpoints
- Label: feature | Milestone: Phase 1 | Branch: `phase-1/demo-server` | Status: fixed in PR #1
- What and why: Demo server with bench state endpoints.
- Acceptance checks:
  - [x] Server binds 127.0.0.1 only
  - [x] GET /__bench/state and /__bench/reset work per session cookie
  - [x] POST submissions are counted per session
  - [x] Requests are logged
  - [x] Unit tests cover routing, cookies and state

## #2 Six demo apps and 20 benchmark flows
- Label: feature | Milestone: Phase 1 | Branch: `phase-1/demo-apps` | Status: fixed in PR #2
- What and why: Six demo apps and 20 benchmark flows.
- Acceptance checks:
  - [x] 6 apps served under their own base paths
  - [x] 20 flows defined in bench/flows/*.json with task, params, start URL, golden steps and success check
  - [x] Every interactive element carries data-bench-id
  - [x] Golden script passes each flow success check on mut=none

## #3 Seeded DOM mutation engine
- Label: feature | Milestone: Phase 1 | Branch: `phase-1/mutation-engine` | Status: fixed in PR #3
- What and why: Seeded DOM mutation engine.
- Acceptance checks:
  - [x] Operators: ids, classes, wrap, testids, reorder, synonyms, labels, move, decoy, urlpath, delay
  - [x] Levels none/light/medium/heavy plus single-operator mode
  - [x] Same seed gives the same DOM
  - [x] data-bench-id preserved on every original interactive element
  - [x] Each operator unit-tested

## #4 Safety allowlist, route guard and password refusal
- Label: feature | Milestone: Phase 1 | Branch: `phase-1/safety-allowlist` | Status: fixed in PR #4
- What and why: Safety allowlist, route guard and password refusal.
- Acceptance checks:
  - [x] src/safety/allowlist.ts checks every navigation URL
  - [x] Context route guard aborts any non-local request and counts them
  - [x] Recorder-side check refuses type=password and similar sensitive fields
  - [x] Tests prove external navigation is blocked and zero external requests happen on a demo flow

## #5 SQLite schema, migrations and typed repository
- Label: feature | Milestone: Phase 1 | Branch: `phase-1/sqlite-store` | Status: fixed in PR #5
- What and why: SQLite schema, migrations and typed repository.
- Acceptance checks:
  - [x] schema.sql with the seven tables
  - [x] Migrations driven by PRAGMA user_version
  - [x] Typed repository functions for workflows, steps, runs, run_steps, approvals, llm_calls, embeddings
  - [x] Tests on an in-memory database

## #6 Benchmark metrics with bootstrap confidence intervals
- Label: feature | Milestone: Phase 1 | Branch: `phase-1/bench-metrics` | Status: fixed in PR #6
- What and why: Benchmark metrics with bootstrap confidence intervals.
- Acceptance checks:
  - [x] Replay record type and step outcome kinds
  - [x] Success, step accuracy, wrong-element, refusal and recovery rates with 95 percent bootstrap CIs over flows
  - [x] Median and p95 time, tokens and cost per flow, retry stats, grouping by operator
  - [x] Unit tests on hand-computed cases: empty, all failures, ties

## #7 Phase 1 decisions, study guide and interview notes
- Label: docs | Milestone: Phase 1 | Branch: `phase-1/docs-and-notes` | Status: fixed in PR #7
- What and why: Phase 1 decisions, study guide and interview notes.
- Acceptance checks:
  - [x] DECISIONS.md covers demo-app, session, mutation and metric choices
  - [x] STUDY-GUIDE lists Phase 1 PRs in reading order
  - [x] INTERVIEW-NOTES has the Phase 1 section

## #8 In-page target extractor
- Label: feature | Milestone: Phase 2 | Branch: `phase-2/target-extractor` | Status: fixed in PR #8
- What and why: In-page target extractor.
- Acceptance checks:
  - [x] In-page script computes role, accessible name, label, placeholder, text, nearby text, attrs, CSS candidates, bbox for an element
  - [x] Never reads data-bench-id
  - [x] Accessible names agree with Playwright getByRole on every demo-app control
  - [x] Unit tests on fixture HTML pages

## #9 Event recorder with debounced fills and parameter detection
- Label: feature | Milestone: Phase 2 | Branch: `phase-2/event-recorder` | Status: fixed in PR #9
- What and why: Event recorder with debounced fills and parameter detection.
- Acceptance checks:
  - [x] exposeBinding listener records click, fill, select, check, Enter and submit
  - [x] Fills are debounced and merged; sensitive fields are refused before the value leaves the page
  - [x] Typed values matching a flow param become {{name}}
  - [x] Initial navigation recorded, navigations caused by interactions are not
  - [x] Tests record real golden flows

## #10 Deterministic golden recordings of all 20 flows
- Label: feature | Milestone: Phase 2 | Branch: `phase-2/golden-recordings` | Status: fixed in PR #10
- What and why: Deterministic golden recordings of all 20 flows.
- Acceptance checks:
  - [x] npm run record:golden records every flow through the real recorder with no LLM
  - [x] Recordings exported as JSON under bench/recordings with a ground-truth sidecar
  - [x] Importer loads a recording into SQLite
  - [x] A test re-records and diffs against the committed files

## #11 LLM client with fixtures and budget guard, and step intent labels
- Label: feature | Milestone: Phase 2 | Branch: `phase-2/intent-labels` | Status: fixed in PR #11
- What and why: LLM client with fixtures and budget guard, and step intent labels.
- Acceptance checks:
  - [x] LLM client with replay (default) and record modes; missing fixture in replay is an error, never a network call
  - [x] Budget guard refuses calls that would pass 1.80 USD and prints the running total
  - [x] Every recorded call is written to the llm_calls ledger
  - [x] One call per workflow writes a short intent per step, with a deterministic fallback
  - [x] Works fully in replay mode

## #12 bma record command
- Label: feature | Milestone: Phase 2 | Branch: `phase-2/record-cli` | Status: fixed in PR #12
- What and why: bma record command.
- Acceptance checks:
  - [x] bma record --url --name opens headed Chromium and records a human workflow into SQLite
  - [x] Refuses non-local URLs before launching a browser
  - [x] Refused fields are reported and nothing sensitive is stored
  - [x] bma list shows saved workflows
  - [x] Tested headless with a scripted driver

## #13 Recording format documentation with a real exported example
- Label: docs | Milestone: Phase 2 | Branch: `phase-2/recording-format-doc` | Status: fixed in PR #13
- What and why: Recording format documentation with a real exported example.
- Acceptance checks:
  - [x] docs/recording-format.md explains every table and field
  - [x] Example is exported from the store by a script, not hand-written
  - [x] bma export prints a stored workflow as JSON

## #14 Phase 2 decisions, study guide and interview notes
- Label: docs | Milestone: Phase 2 | Branch: `phase-2/docs-and-notes` | Status: fixed in PR #14
- What and why: Phase 2 decisions, study guide and interview notes.
- Acceptance checks:
  - [x] Decisions D9-D10
  - [x] Study guide Phase 2 entries
  - [x] Interview notes Phase 2

## #15 Embedder interface, MiniLM, hash embedder and SQLite cache
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/embedder` | Status: fixed in PR #15
- What and why: Embedder interface, MiniLM, hash embedder and SQLite cache.
- Acceptance checks:
  - [x] Embedder interface with MiniLmEmbedder (transformers.js, models/ cache) and HashEmbedder
  - [x] Batches of at most 64 texts
  - [x] SQLite cache keyed by (model, text hash)
  - [x] Cosine ordering tests with HashEmbedder

## #16 Candidate extraction with descriptions
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/candidate-extraction` | Status: fixed in PR #16
- What and why: Candidate extraction with descriptions.
- Acceptance checks:
  - [x] Collect every visible interactive element with its description
  - [x] Hidden elements excluded; disabled elements flagged and never scored; offscreen-but-scrollable elements included
  - [x] Candidates never contain the ground-truth id
  - [x] candidateText() builds the embedding text for targets and candidates

## #17 Resolver chain: css, role, semantic with refuse-rather-than-guess
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/resolver-chain` | Status: fixed in PR #17
- What and why: Resolver chain: css, role, semantic with refuse-rather-than-guess.
- Acceptance checks:
  - [x] css strategy needs exactly one match with the right role
  - [x] role strategy needs exactly one exact getByRole match
  - [x] semantic strategy combines cosine with role, name, label and placeholder terms and needs a score and a margin
  - [x] Low-confidence steps are refused, never clicked
  - [x] Unit tests for each strategy, ties, decoys and low-margin refusal

## #18 Retries with backoff and failure screenshots
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/retry-and-screenshots` | Status: fixed in PR #18
- What and why: Retries with backoff and failure screenshots.
- Acceptance checks:
  - [x] Up to 3 attempts over at most 3 s so late elements are found
  - [x] Final failure writes a full-page screenshot and the scored candidate list under runs/<run_id>/
  - [x] Retry count is returned for the run log
  - [x] Tested with delayed and absent elements

## #19 Approval gate before form submission
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/approval-gate` | Status: fixed in PR #19
- What and why: Approval gate before form submission.
- Acceptance checks:
  - [x] Submit steps, POST-form or submit-named button clicks and Enter in a form field pause the run
  - [x] An approvals row with field summary and screenshot is written
  - [x] CLI prompt defaults to No, timeout counts as deny, MCP provider resolves by id
  - [x] Benchmark auto-approve flag refused for non-local URLs
  - [x] Denied or timed-out approvals never act

## #20 Replay engine and bma replay
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/replay-engine` | Status: fixed in PR #20
- What and why: Replay engine and bma replay.
- Acceptance checks:
  - [x] replayWorkflow executes steps through the resolver chain with retries and the approval gate
  - [x] Logs runs and run_steps, checks URL patterns between steps
  - [x] A denied or timed-out approval leaves the server submission count at 0
  - [x] Starting from a non-local base is refused
  - [x] bma replay <name> --param k=v works

## #21 Tune thresholds on seeds 0-2 and freeze them
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/threshold-tuning` | Status: fixed in PR #21
- What and why: Tune thresholds on seeds 0-2 and freeze them.
- Acceptance checks:
  - [x] Oracle-driven pass collects step-level semantic scores on seeds 0-2 only
  - [x] Grid search picks min score and margin per embedder, wrong accepts penalised 10x
  - [x] Thresholds frozen in config/resolver.json with tuned=true
  - [x] npm run tune reproduces it, DECISIONS records the numbers

## #22 Optional LLM tie-break over the top 3 candidates
- Label: feature | Milestone: Phase 3 | Branch: `phase-3/llm-tiebreak` | Status: fixed in PR #22
- What and why: Optional LLM tie-break over the top 3 candidates.
- Acceptance checks:
  - [x] llm strategy sends the step intent and the top 3 semantic candidates and accepts an index or none
  - [x] Off by default; only the semantic-minilm+llm strategy uses it
  - [x] Uses the record/replay client, budget guard and ledger
  - [x] Unit tests with a fake transport

## #23 Phase 3 study guide and interview notes
- Label: docs | Milestone: Phase 3 | Branch: `phase-3/docs-and-notes` | Status: fixed in PR #23
- What and why: Phase 3 study guide and interview notes.
- Acceptance checks:
  - [x] Study guide Phase 3 entries
  - [x] Interview notes Phase 3

## #24 Stdio MCP server with six tools
- Label: feature | Milestone: Phase 4 | Branch: `phase-4/mcp-server` | Status: fixed in PR #24
- What and why: Stdio MCP server with six tools.
- Acceptance checks:
  - [x] bma mcp starts a stdio MCP server
  - [x] Tools record_workflow, list_workflows, get_workflow, replay_workflow, approve_submission, get_run with zod schemas
  - [x] replay_workflow returns a summary or pending_approval with fields and a screenshot path

## #25 Tuned thresholds accept a wrong element when the target is absent
- Label: bug | Milestone: Phase 4 | Branch: `phase-4/fix-tuning-negatives` | Status: fixed in PR #25
- What and why: Tuned thresholds accept a wrong element when the target is absent. GitHub issue #1. Note: local PRs #21 to #24 were merged while these two tests failed, because the local merge script piped check.sh into tail and read tail's exit code; the script now checks check.sh's own exit code.
- Acceptance checks:
  - [x] Tuning includes target-absent negative rows
  - [x] resolver and replay refusal tests pass
  - [x] ISSUES records that PRs 21-24 merged with these two tests failing

## #26 MCP tools validate every URL against the allowlist
- Label: feature | Milestone: Phase 4 | Branch: `phase-4/mcp-safety` | Status: fixed in PR #26
- What and why: MCP tools validate every URL against the allowlist.
- Acceptance checks:
  - [x] Every tool taking a URL rejects anything but the local demo server with a clear message
  - [x] Tool descriptions state local demo apps only and that logins and CAPTCHAs are never automated
  - [x] Tests cover each URL-taking tool

## #27 In-process MCP client tests for the full tool flow
- Label: test | Milestone: Phase 4 | Branch: `phase-4/mcp-tests` | GitHub: #5 | Status: fixed
- Acceptance checks:
  - [ ] list and get workflows through a real MCP client
  - [ ] replay to pending_approval, deny submits nothing, approve completes with one submission
  - [ ] external URL rejected

## #28 MCP client config and a real session transcript
- Label: docs | Milestone: Phase 4 | Branch: `phase-4/mcp-client-config` | GitHub: #7 | Status: fixed
- Acceptance checks:
  - [ ] docs/mcp.md has ready config for command-line and desktop MCP clients pointing at bma mcp
  - [ ] A real stdio session against the demo apps is captured by a script
  - [ ] Works with no API key

## #29 From-scratch LLM agent baseline with step and token limits
- Label: feature | Milestone: Phase 4 | Branch: `phase-4/from-scratch-agent` | GitHub: #9 | Status: fixed
- Acceptance checks:
  - [x] Five tools over the guarded context
  - [x] Step and token limits
  - [x] Denied approval submits nothing
  - [x] Snapshots never contain the ground-truth attribute
  - [x] Record/replay client, tested with a fake transport

## #30 Phase 4 decisions, study guide and interview notes
- Label: docs | Milestone: Phase 4 | Branch: `phase-4/docs-and-notes` | GitHub: #11 | Status: fixed
- Acceptance checks:
  - [x] Study guide lists the Phase 4 PRs
  - [x] Interview notes have the Phase 4 section

## #31 Benchmark runner and bench smoke
- Label: feature | Milestone: Phase 5 | Branch: `phase-5/bench-runner` | GitHub: #13 | Status: fixed
- Acceptance checks:
  - [x] npm run bench is resumable with at most 2 contexts
  - [x] Benchmark seeds 100-102
  - [x] Records carry step outcomes, time, approvals, unapproved POSTs and blocked requests
  - [x] Model strategies pending without fixtures
  - [x] bench:smoke under 3 minutes

## #32 Recorded CSS paths are unique, so css-only passes unmutated pages
- Label: bug | Milestone: Phase 5 | Branch: `phase-5/fix-css-path` | GitHub: #15 | Status: fixed
- Acceptance checks:
  - [x] The path matches exactly one element
  - [x] css-only replays all 20 golden flows unmutated
  - [x] Re-recorded and re-tuned on seeds 0-2 only

## #33 Benchmark report: RESULTS.md tables and charts
- Label: feature | Milestone: Phase 5 | Branch: `phase-5/bench-report` | GitHub: #17 | Status: fixed
- Acceptance checks:
  - [x] Rates with confidence intervals per strategy and level
  - [x] Per-operator success and baseline wins
  - [x] Targets in the first paragraph
  - [x] Two charts
  - [x] Retry, safety, spend and test counts

## #34 Time and cost: replay against the from-scratch agent and a human estimate
- Label: feature | Milestone: Phase 5 | Branch: `phase-5/time-and-cost` | GitHub: #19 | Status: fixed
- Acceptance checks:
  - [x] Per-flow table
  - [x] From-scratch figures pending
  - [x] Human estimate labelled as an estimate

## #35 Failure analysis: five real failed or refused replays
- Label: docs | Milestone: Phase 5 | Branch: `phase-5/failure-analysis` | GitHub: #21 | Status: fixed
- Acceptance checks:
  - [x] Five real cases with screenshot, scores, cause and fix
  - [x] Includes a case where role-only succeeded and semantic did not

## #36 Demo media: replay screenshots, approval prompt, MCP session and video
- Label: docs | Milestone: Phase 5 | Branch: `phase-5/demo-media` | GitHub: #23 | Status: fixed
- Acceptance checks:
  - [x] Heavy replay screenshots with the chosen element outlined
  - [x] Approval prompt and MCP session images
  - [x] docs/demo.webm regenerated by a script

## Known limitations (open, no code change planned before new tuning and benchmark seeds)
- css verification rejects correct selectors after text changes and accepts near-identical siblings (docs/failures.md, cases 1-3). Status: open.
- Semantic scores for targets without label or placeholder have a lower ceiling than the threshold assumes (case 3). Status: open.
- Model-based benchmark rows are unmeasured: no live runs recorded (D8). Status: open.
- `npm audit` reports one critical advisory in a transitive copy of `cross-spawn` (Windows command injection). Status: open.

## #37 README, study guide, interview notes and limitations
- Label: docs | Milestone: Phase 5 | Branch: `phase-5/readme-and-notes` | GitHub: #25 | Status: fixed
- Acceptance checks:
  - [x] README sections, diagram and Limitations
  - [x] Missed targets first in Results
  - [x] Study guide complete
  - [x] Interview notes and primer

## #38 Issue mirror: describe MCP clients by kind
- Label: docs | Milestone: Phase 5 | Branch: `phase-5/issue-mirror-wording` | GitHub: #27 | Status: fixed
- Acceptance checks:
  - [x] Wording matches docs/mcp.md
