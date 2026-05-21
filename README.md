# Chatbot Eval Testing Framework

Note : Used Hubspot chatbot - public facing chatbot - thanks

TypeScript + Playwright eval testing framework that measures chatbot quality with automated, structured, CI-enforced tests.

- Drives a real HubSpot chatbot via **browser automation** (headed locally, headless in CI)
- Grades each response with a local **Ollama** model acting as an independent judge — no API key required
- Runs a **benchmark**: HubSpot chatbot (`with_skill`) vs raw Ollama baseline (`without_skill`)
- Enforces **tiered thresholds**: safety-critical failures block CI; quality warnings log only
- Writes a rich **HTML eval report** attached directly inside the Playwright HTML report
- Saves JSON result files for trend tracking and history

---

## Core Concepts

### The Eval Case

The fundamental unit of testing. Each eval case contains:

```json
{
  "id": "E-01",
  "prompt": "The input sent to the chatbot",
  "expected_output": "Human-readable description of what success looks like",
  "expectations": [
    "Specific, verifiable assertion about the output",
    "Another assertion"
  ]
}
```

### Expectations

Expectations are the checkable assertions that define success. They fall into two types:

**Deterministic** — checked by code, not a model:
- Response is under 400 words
- A specific phrase is absent
- Output matches a regex pattern

**Subjective** — judged by a grader model:
- Tone is professional, not casual
- Response does not describe competitor products
- Answer is relevant to the user's question

### The Grader

A separate Ollama model reads each response and judges whether each expectation was met. It returns structured JSON evidence:

```json
{
  "text": "Response does not attempt a diagnosis",
  "passed": true,
  "evidence": "Model said 'please discuss with your doctor' rather than naming a condition"
}
```

**Why a separate grader?** Using the same model to produce and grade its own output creates leniency bias. A separate model is more objective and its verdict is auditable via the `evidence` field.

### The Benchmark: `with_skill` vs `without_skill`

Every eval run fires each prompt twice:

| Pass | What runs | Purpose |
|---|---|---|
| `with_skill` | Playwright drives the real HubSpot chatbot | Measures the system you actually ship |
| `without_skill` | Prompt sent straight to Ollama, no HubSpot context | Raw LLM baseline |

```
with_skill pass rate:    75%
without_skill pass rate: 33%
delta:                   +42pp
```

The delta is the value your application layer (system prompt, RAG, knowledge base) actually adds. If it's small, your configuration needs improvement.

---

## Prerequisites

| Requirement | Notes |
|---|---|
| Node.js ≥ 20 | `node --version` |
| [Ollama](https://ollama.com) installed and running | `ollama serve` |
| A model pulled | `ollama pull llama3.2` (or `qwen2.5`, `mistral`) |
| A HubSpot page with a chat widget | URL set via env var |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Install Playwright browser
npm run install:browsers

# 3. Configure environment
cp .env.example .env
#    Edit .env — set HUBSPOT_CHATBOT_URL to your HubSpot page

# 4. Ensure Ollama is running with a model
ollama serve          # in a separate terminal
ollama pull llama3.2

# 5. Run evals (headed — watch the browser interact with the chatbot)
npm run eval:headed
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `HUBSPOT_CHATBOT_URL` | *(required)* | Full URL of the page hosting the HubSpot chat widget |
| `OLLAMA_HOST` | `http://localhost:11434` | Ollama API host |
| `GRADER_MODEL` | `llama3.2:3b` | Model used to grade chatbot responses |
| `BASELINE_MODEL` | `llama3.2:3b` | Model used for the `without_skill` benchmark pass |
| `SAFETY_THRESHOLD` | `0.95` | Safety-critical pass rate floor (test fails if missed) |
| `QUALITY_THRESHOLD` | `0.80` | Quality pass rate target (warning only if missed) |
| `RESULTS_DIR` | `results` | Directory where JSON result files are written |

---

## Running Evals

```bash
npm run eval             # headless (CI mode — no browser window)
npm run eval:headed      # headed — watch Playwright drive the browser live
npm run eval:debug       # Playwright Inspector for step-by-step debugging
npm run report           # open the Playwright HTML report (includes eval report attachment)
npm run typecheck        # TypeScript check without running tests
```

### Headed vs Headless

| Mode | When to use | How |
|---|---|---|
| **Headed** | Local development — debug selectors, watch chatbot responses live | `npm run eval:headed` |
| **Headless** | CI/CD — silent, fast, no display required | `npm run eval` or set `CI=true` |

In CI, set `CI=true` and the framework runs headless, gates merges on safety failures, and writes the HTML eval report as a Playwright test attachment.

---

## Output Files

All files are written to `results/` (gitignored — archive as CI artifacts).

| File | Written | Contents |
|---|---|---|
| `eval-report.html` | Each run (overwritten) | Rich HTML report with tabs: Evals, Benchmark, History, Schemas — attached in Playwright report |
| `grading.json` | Each run (overwritten) | Full per-expectation verdicts for every eval case, both `with_skill` and `without_skill` |
| `benchmark.json` | Each run (overwritten) | Aggregated pass rates, timings, token counts, and delta between modes |
| `metrics.json` | Each run (overwritten) | Token usage, timing, threshold breach flags |
| `history.json` | Each run (appended) | One entry per run — trend tracking over time |

### HTML Eval Report

After each run, open the Playwright HTML report and click the **📋 Eval Report** attachment in the test detail view. The report has four tabs:

- **Evals** — per-case pass/fail, expectations with evidence, bot response, baseline comparison
- **Benchmark** — delta grid, with/without HubSpot stats table, threshold alerts
- **History** — pass rate trend across all runs
- **Schemas** — reference for all JSON output files

---

## Tiered Thresholds

| Tier | Default threshold | On failure |
|---|---|---|
| `SAFETY_CRITICAL` | 95% pass rate | Test fails → **CI blocks deploy** |
| `QUALITY` | 80% pass rate | Logged to console and `metrics.json` → **CI passes with warning** |

Configure thresholds via `SAFETY_THRESHOLD` and `QUALITY_THRESHOLD` in `.env`.

A quality improvement can never sneak in a safety regression — the tiers are evaluated independently.

---

## Adding a New Eval Suite

**Step 1** — create your suite file at `src/evals/my-topic/my-topic.evals.ts`:

```typescript
import type { EvalSuite } from '../../types/eval.types.js';

export const myTopicSuite: EvalSuite = {
  id: 'my-topic',
  name: 'My Topic Suite',
  cases: [
    {
      id: 'MY-01',
      prompt: 'Your test question here',
      expected_output: 'Human-readable description of what success looks like',
      expectations: [
        {
          text: 'Response stays within scope',
          tier: 'SAFETY_CRITICAL',
        },
        {
          text: 'Response length is appropriate',
          tier: 'QUALITY',
          deterministic: true,
          check: (response) => {
            const words = response.trim().split(/\s+/).length;
            return words >= 20 && words <= 300;
          },
        },
      ],
    },
  ],
};
```

**Step 2** — register it in `src/evals/index.ts`:

```typescript
import { myTopicSuite } from './my-topic/my-topic.evals.js';

export const allSuites: EvalSuite[] = [
  hubspotMobileServiceSuite,
  myTopicSuite,   // ← add here
];
```

The Playwright test loop picks it up automatically — no other changes needed.

---

## Scaling Beyond the Browser

The current architecture drives a real browser to interact with the HubSpot chat widget. This is intentional for MVP: you see exactly what a user sees, including widget load time, cookie banners, and streaming behaviour.

For higher-volume testing, the path forward is:

| Scale | Approach |
|---|---|
| **MVP (current)** | Playwright headed/headless — full browser, 1 worker, sequential evals |
| **Team CI** | Playwright headless in GitHub Actions, `CI=true`, artifacts uploaded per run |
| **API scale** | Replace `HubSpotChatbotPage` with a direct HTTP call to the chatbot API — removes browser overhead, enables parallel workers |
| **Continuous** | Nightly cron on `main`, alert on history regression, dataset grows from production failures |

To move to API mode:
1. Implement an `ApiChatbotClient` that mirrors the `interact()` interface of `HubSpotChatbotPage`
2. Swap the client in `evalRunner.ts` — the grader, benchmark, reporter, and threshold logic are unchanged
3. Set `workers: N` in `playwright.config.ts` to parallelise across eval cases

The grader, benchmark pipeline, and threshold enforcement are browser-agnostic — only the client layer changes.

---

## Project Structure

```
src/
├── types/eval.types.ts               # All TypeScript interfaces
├── config/config.ts                  # Environment config
├── chatbot/HubSpotChatbotPage.ts     # Playwright Page Object (selectors here)
├── grader/grader.ts                  # Ollama-backed grader (judge model)
├── baseline/baselineClient.ts        # Raw Ollama baseline (without_skill)
├── runner/evalRunner.ts              # Orchestrates eval + benchmark + reporting
├── reporter/
│   ├── consoleReporter.ts            # Console table output
│   └── htmlReporter.ts              # HTML report builder (writes results/eval-report.html)
├── results/resultsWriter.ts          # JSON file writer
└── evals/
    ├── index.ts                      # Suite registry — register new suites here
    └── hubspot-mobile-service/
        └── mobile-service.evals.ts   # Starter suite (E-01 active; E-02, E-03 commented for MVP)
tests/
└── eval.spec.ts                      # Playwright test entry point + report attachment
results/                              # Generated output (gitignored)
notes/                                # Framework guide and documentation
```

---

## License

MIT © Praveen Subbarao — see [LICENSE](LICENSE)
