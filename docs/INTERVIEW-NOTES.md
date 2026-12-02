# Interview notes

Updated after every phase.

## Phase 1: demo apps, store and harness

### What this phase built
- Six local demo web apps (bookshop, library, jobs, recipes, docs, helpdesk) and 20 benchmark flows with server-side success checks.
- A seeded mutation engine with 11 operators in three levels, plus a single-operator mode.
- A hard safety boundary: URL allowlist, context-level route guard, refusal to record password and payment fields.
- A SQLite store with versioned workflows, runs, approvals, an LLM cost ledger and an embedding cache.
- Benchmark metrics with bootstrap confidence intervals.

### Key design decisions (and "why not X?")
- Pages are DOM trees, not strings (D3). Why not a headless framework like React? Mutations would fight the framework's own ids and rendering.
- Ground truth is an attribute the resolver may not read, and success is judged by the server (D5). Why not trust the agent? An agent that clicks the wrong button and reports success would score perfectly.
- Safety is code, not a README promise: every request is checked in the route guard. Why not just point at local URLs? Because a bug in the agent should still be unable to touch a real site.
- Bootstrap over flows (D7). Why not a normal binomial interval? Replays of one flow share the same page structure, so they are correlated.

### Hardest problem
Keeping the mutated pages functional. Decoys must be inert, aliased `/v2` links must route, and delayed controls must appear. A test runs all 20 golden flows under heavy mutation, which caught nothing only because the operators were designed around it (decoys are `type=button`, the server strips `/v2`).

### Likely questions
1. *How do you know the benchmark is fair?* Same pages for every strategy, seeded mutations, ground truth hidden from the resolver, tuning on seeds 0-2 and evaluation on 100+.
2. *What stops the agent hitting a real website?* `Allowlist` plus `installRouteGuard`, tested with a blocked `https://example.com` navigation and a count of zero blocked requests on a full flow.
3. *Why SQLite?* One local file, transactional writes for multi-step workflows, no server to run; `user_version` migrations are enough for one schema.
4. *Why cookies for session state?* Two parallel browser contexts must not share carts or counters, and URLs should stay clean.
5. *What does a bootstrap CI over flows mean?* Resample whole flows with replacement, recompute the rate 2,000 times, take the 2.5th and 97.5th percentiles; it respects that replays of one flow are not independent.

### Files to open
`demo-apps/mutate.ts`, `src/safety/guard.ts`, `src/memory/store.ts`, `src/bench/metrics.ts`, `tests/mutated-flows.test.ts`.

## Phase 2: recorder

### What this phase built
- An in-page describer: role, accessible name, label, placeholder, text, nearby text, allowlisted attributes and CSS candidates for any element.
- A recorder using `exposeBinding`: clicks, debounced fills, selects, checkboxes, Enter and submit become steps; typed values equal to a param become `{{name}}`.
- Passwords and payment fields are refused before the value leaves the page.
- 20 deterministic golden recordings, a record/replay LLM client with a budget guard, and `bma record`.

### Key decisions (and "why not X?")
- Plain JS injected into the page (D9). Why not TypeScript? Bundler helpers break inside the page.
- Accessible names verified against Playwright (D10). Why not trust my own computation? The role-only baseline would be unfair.
- LLM calls through fixtures, replay by default (D8). Why not call the API in tests? Flaky, costly, and CI must need no key.

### Hardest problem
Recording faithfully: Enter in a field makes the browser click the default button (a phantom click), `document.open` (used by `setContent`) silently removes listeners, and Playwright's `selectOption` fires synthetic events, so filtering on `isTrusted` was wrong. Each was found by a failing test.

### Likely questions
1. *How does recording know a value is a parameter?* Exact, case-insensitive match against default param values at record time.
2. *How do you keep secrets out of the store?* The page script sends only a refusal for sensitive fields; the Node side checks again; a test types a password and greps the output.
3. *Why record the accessible name?* It is the most stable cross-redesign signal and what Playwright role locators use.
4. *What if the LLM fixture is missing in CI?* The test fails with the fixture key; nothing calls the network.
5. *Why a ground-truth sidecar?* The scorer needs the right answer without the resolver ever seeing it.

### Files to open
`src/page/bma-page.js`, `src/recorder/recorder.ts`, `src/llm/client.ts`, `tests/recorder.test.ts`.

## Phase 3: replayer, resolver and approval gate

### What this phase built
- A resolver chain: recorded CSS (verified), Playwright role locator, then semantic matching with MiniLM embeddings plus role, name, label and placeholder bonuses, accepted only above a score floor and a margin over the runner-up.
- Retries with backoff (attempts at 0, 1 and 3 s) and failure screenshots with the scored candidates.
- An approval gate that pauses before any state-changing submission and writes an approvals row; deny, timeout and errors all mean "do not act".
- The replay engine and `bma replay`, and thresholds tuned on seeds 0-2 only.

### Key decisions (and "why not X?")
- Refuse rather than guess. Why not click the best match? A wrong click (submitting the wrong form) is worse than a stopped run a human can resume.
- Identity and context embedded separately (contextWeight 0.25). Why not one string? Neighbours share context, which made "Search" look 0.82 similar to "Clear everything".
- css hits are verified in the full chain but not in css-only. Why? css-only must behave like a naive tool to be an honest baseline; the chain should not inherit its positional mistakes.
- Per-embedder thresholds (D13). Why not one pair? Cosine scales differ between models.

### Hardest problem
Getting thresholds without cheating. Tuning on the benchmark seeds would inflate results, and tuning on full replays mixes resolver errors with cascading failures. The oracle-driven pass acts on the ground-truth element at each step, so every step is scored on a realistic page, and only steps that css and role cannot resolve are used.

### Likely questions
1. *What is an accessible name?* The text assistive technology announces for an element: from aria-labelledby, aria-label, a label, the content, or title. Playwright's `getByRole(role, {name})` matches it.
2. *Why embeddings at all if role locators exist?* Role locators need the exact name; synonyms ("Add to basket") and label rewrites break them. Embeddings score meaning, not spelling.
3. *What is cosine similarity?* The cosine of the angle between two vectors: 1 for the same direction, 0 for unrelated. Normalized sentence embeddings make it a cheap similarity score.
4. *How do you avoid clicking a decoy?* The margin rule: if the best candidate does not clearly beat the runner-up, the step is refused.
5. *What happens on a submit?* The run pauses, writes the field summary and a screenshot, and waits for y/N (default No) or an MCP approval; a denial leaves the server submission count at 0 (tested).

### Files to open
`src/resolver/chain.ts`, `src/resolver/strategies.ts`, `src/replay/engine.ts`, `src/replay/approval.ts`, `scripts/tune.ts`.

## Phase 4: MCP server and the from-scratch baseline

### What this phase built
- A stdio MCP server with six tools: list, get, record, replay, approve and get_run.
- Replays that pause as `pending_approval` and wait for `approve_submission`; every URL goes through the allowlist before a browser starts.
- A client config for the server and a real stdio session captured by a script.
- A memory-less LLM agent with five page tools, turn and token limits and the same approval gate, as the "do it from scratch" comparison.

### Key decisions (and "why not X?")
- A replay runs in the background and the tool call returns at the first pause. Why not block until the end? The approval is a second tool call, so a blocking replay would deadlock the client.
- Approval is its own tool. Why not an `approve=true` argument on replay? The assistant would approve before anyone had seen the field summary.
- The baseline agent sees page text plus numbered elements and only the newest snapshot (D15). Why not raw HTML? It would inflate its token cost and make replay look better than it is.

### Hardest problem
Two refusal tests were failing on `main` although four pull requests had merged: the local merge script piped the check script into `tail` and read the exit code of `tail`. The fix was to read the real exit code, and then to fix the cause of the failures: thresholds tuned only on pages where the target exists accept a wrong element when it is gone (D14).

### Likely questions
1. *What is MCP?* A protocol that lets an assistant discover and call tools a server offers, here over stdin and stdout. Each tool has a name, a description and a typed input schema.
2. *Can an assistant skip the approval?* Not through replay: the engine blocks until `approve_submission` resolves the approval id, and a timeout counts as a denial. It can call `approve_submission` itself, so the client's own tool permission prompt is the human check there; that is a limit I state.
3. *What stops a tool being pointed at a real site?* `checkUrl` rejects it with a clear message before a browser starts, and the route guard would abort the request anyway.
4. *How do you compare against an agent without memory fairly?* Same pages, same browser guard, same success check from server state, and a compact page view with limits generous for these flows.
5. *Have you measured it?* Not yet: no model calls have been recorded, so those rows are marked pending. The loop is tested with a scripted fake model.

### Files to open
`src/mcp/server.ts`, `tests/mcp-flows.test.ts`, `docs/mcp-transcript.md`, `src/agent/scratch.ts`.

## Phase 5: benchmark, results and docs

### What this phase built
- A resumable benchmark: 2,960 replays over 20 flows, four mutation levels, single operators and a denial pass.
- A report generator for RESULTS.md and two charts, with targets judged by code.
- A failure analysis with five seeded, reproducible cases, and demo media generated from real runs.

### Key decisions (and "why not X?")
- Judge success from server state and safety from the server's request log. Why not the engine's own status? An agent that did the wrong thing can still finish.
- Fix a recorder bug that weakened a baseline, re-tune on seeds 0-2 and rerun (D17). Why not leave it? css-only at 85% with no mutation was my bug, not the baseline's limit.
- Do not touch the resolver after seeing weak results. Why not lower the threshold? The benchmark seeds would stop being a test set.

### Hardest problem
Understanding why the semantic chain barely beat the baselines. The per-operator table showed css-only at 100% on synonyms while my chain fell to 18%. The cause was my own safety check on CSS hits: it rejected correct selectors after a synonym and passed wrong siblings with similar names. Wrong siblings scored higher in cosine similarity than right synonyms, so no single threshold can separate them.

### Likely questions
1. *Your targets were missed. What did you learn?* Per-step gains do not become completed flows when a flow needs five to ten steps, and a verification step can cost more than it protects. I can show both with numbers and cases.
2. *What would you change first?* Order the strategies by how trustworthy their evidence is: exact role and name, then id or test id, then positional CSS only if semantic ranking agrees. I would tune on new seeds and score on fresh ones.
3. *Is the benchmark realistic?* Only partly: the mutations are synthetic and the apps are mine. It is good for comparing strategies on identical pages, not for claiming a success rate on real sites.
4. *Why bootstrap over flows?* Replays of one flow across seeds are correlated, so resampling replays would give intervals that are too narrow.
5. *How much money did replay save?* Not measured: no live model runs are recorded. Replay itself makes no model calls; the comparison rows say pending.

### Files to open
`RESULTS.md`, `docs/failures.md`, `src/bench/run-job.ts`, `src/bench/report.ts`, `src/resolver/strategies.ts`.

## Primer

- **Accessible name.** The text assistive technology announces for an element, taken from `aria-labelledby`, `aria-label`, a `<label>`, the content or `title`. It tends to survive restyling.
- **Playwright locators.** A description that is resolved against the live page when used. `getByRole('button', { name: 'Search', exact: true })` finds elements by ARIA role and accessible name rather than by DOM path.
- **Embeddings and cosine similarity.** A model turns text into a vector so that related meanings point in similar directions. Cosine similarity is the cosine of the angle between two vectors. It measures relatedness, not identity: "Vegan" and "Vegetarian" are close.
- **MCP.** The Model Context Protocol: a server lists tools with typed inputs, and a client such as an assistant calls them, here over stdin and stdout.
