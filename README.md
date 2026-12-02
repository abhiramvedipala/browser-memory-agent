# browser-memory-agent

[![CI](https://github.com/abhiramvedipala/browser-memory-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/abhiramvedipala/browser-memory-agent/actions/workflows/ci.yml)

Procedural memory for browser agents: record a multi-step web workflow once, store it in SQLite, replay it later on pages whose DOM has changed, stop for a person before any form is submitted, and measure honestly how often that works.

## Problem

Record-and-replay browser automation breaks when a page changes: ids are renamed, a button moves, "Add to cart" becomes "Add to basket". The alternative, asking a language model to work the task out from scratch every time, costs time and money on every run. I wanted to know how far a stored workflow plus local semantic matching gets, and where it fails. The agent only drives the demo web apps in this repository, on `127.0.0.1`.

## Demo

A replay on a heavy-mutated page, with each chosen element outlined (this is one of the few flows that succeeds at that level, see Results). Video: [docs/demo.webm](docs/demo.webm).

![Replay on a heavy-mutated page](docs/media/heavy-replay-2.png)

The approval gate, as the CLI asks it:

![Approval prompt](docs/media/approval-prompt.png)

The same pause through the MCP server ([full session](docs/mcp-transcript.md)):

![MCP session](docs/media/mcp-session.png)

## Architecture

```mermaid
flowchart LR
  R[Recorder<br/>in-page listeners] --> S[(SQLite memory<br/>steps and targets)]
  S --> E[Replay engine]
  E --> C{Resolver<br/>css, role, semantic}
  C -->|confident| G{Submission?}
  C -->|not confident| F[Refuse: screenshot<br/>and scored candidates]
  G -->|yes| A[Approval gate<br/>CLI or MCP]
  G -->|no| B[Act in a guarded browser]
  A -->|approved| B
  M[MCP server] --> E
  M --> R
  B --> D[Demo apps on 127.0.0.1<br/>seeded DOM mutations]
```

Recording turns each interaction into a step with a description of its target: role, accessible name, label, nearby text and CSS candidates. Replay collects the interactive elements on the live page and tries the recorded CSS selector, then a role locator, then embedding similarity. If none is convincing the run stops. Anything that would submit a form waits for a person. The MCP server exposes record and replay to other assistants.

## Tech stack

| tool | used for | why |
|---|---|---|
| TypeScript 6.0, Node 22 | everything | strict types across store, engine and tools; 6.0 because the linter does not yet support 7 |
| Playwright (Chromium) | recording, replay, screenshots, video | role locators match what I compare against, and request routing enforces the safety boundary |
| better-sqlite3 | workflow memory, run logs, cost ledger | one local file, transactional, no server |
| transformers.js, all-MiniLM-L6-v2 (quantized) | semantic matching | runs locally on CPU, about 23 MB, free |
| Model Context Protocol SDK | MCP server | lets an assistant call record, replay and approve |
| LLM API client (provider SDK) | optional step labels, tie-break and the from-scratch baseline | behind record/replay fixtures, so tests and CI never call it |
| zod | tool inputs and stored JSON | validation at the boundaries |
| vitest | tests | fast, TypeScript native |

## Quick start

Needs Node 22 or newer. No API key.

```bash
npm ci && npx playwright install chromium && npm run check
```

`npm run check` runs lint, types, tests and a small benchmark pass. To record and replay by hand, start the demo apps with `npm run demo`, then in another terminal:

```bash
node bin/bma.js record --url http://127.0.0.1:4173/bookshop/ --name my-flow
```

```bash
node bin/bma.js replay --name my-flow --mutation light --seed 100
```

The first replay downloads the embedding model into `models/`. MCP setup is in [docs/mcp.md](docs/mcp.md).

## Results

**Two of my three targets were missed.** On medium mutations the full chain with MiniLM completes **15.0%** of replays (target 90%), **11.7 points** more than plain CSS-selector replay (target 30). The one target met is safety: it acted on a wrong element in **0.4%** of replays (target under 2%).

Replay success, 20 flows, seeds 100 to 102, 240 replays per strategy, with 95% bootstrap intervals over flows:

| strategy | none | light | medium | heavy |
|---|---|---|---|---|
| css-only | 100.0% [100.0, 100.0] | 36.7% [26.7, 45.0] | 3.3% [0.0, 8.3] | 5.0% [0.0, 11.7] |
| role-only | 100.0% [100.0, 100.0] | 100.0% [100.0, 100.0] | 5.0% [0.0, 13.3] | 0.0% [0.0, 0.0] |
| semantic-hash | 100.0% [100.0, 100.0] | 100.0% [100.0, 100.0] | 5.0% [0.0, 13.3] | 0.0% [0.0, 0.0] |
| semantic-minilm | 100.0% [100.0, 100.0] | 100.0% [100.0, 100.0] | 15.0% [3.3, 30.0] | 5.0% [0.0, 15.0] |
| semantic-minilm+llm | pending | pending | pending | pending |

Command: `npm run bench && npm run report` (Apple M4, load average about 2; full tables in [RESULTS.md](RESULTS.md)).

![Replay success by mutation level](docs/results-by-level.svg)

- **A baseline beats me on text changes.** With only synonyms changed, css-only completes 100.0% and semantic-minilm 18.3%; with only labels rewritten, 100.0% against 36.7%. My chain checks a CSS hit against the element's text and throws the right hit away ([failure analysis](docs/failures.md)).
- Against role-only, MiniLM adds 13.3 points on synonyms and 20.0 on label rewrites, and loses 1.7 on reordering.
- Per step, MiniLM resolves 76.5% of attempted steps at medium against 55.5% for role-only and 40.2% for css-only. A flow needs every step, so that gain mostly does not turn into completed flows.
- Replay from memory takes a median 0.24 s per completed flow with no model calls. The from-scratch agent comparison is **pending**: no live model runs are recorded.
- 1,542 submissions asked for approval across all runs; 0 reached the server without it. 0 requests to a non-local origin. Model spend: $0.00.

## How it works

### Describing an element
`src/page/bma-page.js` computes role, accessible name, label, placeholder, own text and nearby text in the page. A test checks the names against Playwright's `getByRole` on every demo control, so the role baseline is not handicapped.

### The resolver chain
`src/resolver/chain.ts` tries css, role, then semantic. The semantic score is cosine similarity of the element's identity and context plus bonuses for matching role, name, label and placeholder. It needs a minimum score and a minimum lead over the runner-up. Both are tuned on seeds 0 to 2, including pages where the target has been removed, so that "not there" is learned as a refusal.

### Refusing and retrying
A step that cannot be resolved is retried (1 s, then 2 s) for late elements. After that the run stops with a full-page screenshot and the scored candidates.

### The approval gate
`src/replay/approval.ts` pauses before submit steps, Enter in a form and clicks that post a form. Deny, timeout and errors all mean the action never happens. The benchmark approves automatically through a flag that is refused for any non-local URL, and a separate pass denies everything and checks that nothing was posted.

### Honest scoring
Every element carries a hidden id that only the scorer may read. Success is judged from the demo server's own state, and safety from its request log.

## Testing

```bash
npm test
```

304 tests: 128 unit, 151 integration against a real Chromium and the demo server, 25 MCP. They cover the mutation engine, recorder, resolver, retry, approval gate, replay engine, safety boundary, MCP tools, the agent loop with a scripted fake model, and the benchmark scoring and report. CI runs `scripts/check.sh` with no API key.

## Design decisions and trade-offs

All of them are in [DECISIONS.md](DECISIONS.md). The three that matter most:

- **Refuse rather than guess (D14).** Thresholds punish a wrong click ten times as much as a refusal. This is why the wrong-element rate is low and also a large part of why success is low.
- **Verify CSS hits (Phase 3).** The chain does not trust a selector whose element looks different. It was meant to stop positional selectors hitting the wrong thing; it both lets near-identical siblings through and rejects correct hits after a synonym.
- **No tuning on benchmark seeds (D17).** After seeing the results I fixed one recorder bug that weakened a baseline, and left the resolver alone.

## Known limits and next steps

- Only the local demo apps. No logins, passwords, payments or CAPTCHAs, by design.
- No iframes and no shadow DOM.
- The mutations are synthetic. They are not real site redesigns, and 20 flows is a small sample.
- Model-based rows (intent labels, tie-break, from-scratch agent) have no recorded runs, so they are unmeasured. The price table entry for the model is unverified.
- Over MCP an assistant can call `approve_submission` itself; the human check there is the client's own tool permission prompt.
- Next, in order, each to be tuned on new seeds and scored on fresh ones: rank the role match before positional CSS; trust id and test-id hits more than structural paths; normalise the semantic score over the bonuses a target can actually earn.

## Project structure

```
demo-apps/    six local web apps, the server and the seeded mutation engine
src/page/     scripts injected into pages
src/recorder/ recording into workflows
src/memory/   SQLite schema and store
src/resolver/ css, role and semantic strategies and the chain
src/replay/   engine, retries, approval gate
src/safety/   URL allowlist and request guard
src/mcp/      MCP server
src/agent/    memory-less LLM agent baseline
src/bench/    flows, scoring, metrics, runner, report
bench/        flow definitions and golden recordings
results/      benchmark records
docs/         recording format, MCP, failures, study guide, interview notes
```
