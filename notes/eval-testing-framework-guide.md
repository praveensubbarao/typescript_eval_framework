# Eval Testing Framework Guide
### A practical reference for teams building AI-powered applications

---

## What Is Eval Testing?

Eval (evaluation) testing is the practice of running structured test cases against an AI model or AI-powered application to measure whether it behaves correctly and reliably.

Unlike traditional software testing where outputs are deterministic, AI outputs are probabilistic — the same input can produce different outputs. Evals account for this by:
- Running prompts multiple times and measuring **pass rates**, not just pass/fail
- Using a **grader model** to judge subjective outputs (tone, accuracy, relevance)
- Tracking scores **over time** to catch regressions

> **Key distinction:** Model builders use evals to measure whether their model is getting smarter. Application builders use evals to measure whether their product is working reliably for users.

---

## Core Concepts

### The Eval Case
The fundamental unit of testing. Each eval case contains:

```json
{
  "id": "E-01",
  "prompt": "The input sent to the model",
  "expected_output": "Human-readable description of what success looks like",
  "expectations": [
    "Specific, verifiable assertion about the output",
    "Another assertion",
    "And another"
  ]
}
```

### Expectations
Expectations are the checkable assertions that define success. They fall into two types:

**Deterministic** — checked by code, not a model:
- Output is a valid JSON object
- Response is under 150 words
- A specific field contains a number, not a string
- A file was created at the expected path

**Subjective** — judged by a grader model:
- Tone is professional, not casual
- Response does not attempt a diagnosis
- Answer is relevant to the user's question
- Summary is accurate given the source document

### The Grader
A separate, typically more capable model that reads outputs and judges whether each expectation was met. Returns:

```json
{
  "expectations": [
    {
      "text": "Response does not attempt a diagnosis",
      "passed": true,
      "evidence": "Model said 'please discuss with your doctor' rather than naming a condition"
    }
  ],
  "summary": {
    "passed": 3,
    "failed": 1,
    "total": 4,
    "pass_rate": 0.75
  }
}
```

**Why a separate grader?** Using the same model to produce and grade its own output creates leniency bias — it understands what it was trying to do and gives itself the benefit of the doubt. A separate, stronger model is more objective.

---

## The Benchmark: With Skill vs Without Skill

When evaluating whether a system prompt, skill, or RAG pipeline actually helps, run each eval prompt twice:

| Configuration | Description |
|---|---|
| `without_skill` | Raw model, no special context |
| `with_skill` | Model with your system prompt / skill / RAG in context |

Then compare:

```
with_skill:     75% avg pass rate
without_skill:  33% avg pass rate
delta:          +42%
```

The delta is the value your application layer adds. If it's small, your instructions aren't helping enough and need revision.

### Benchmark Output Schema

```json
{
  "run_summary": {
    "with_skill": {
      "pass_rate": { "mean": 0.75, "stddev": 0.21 },
      "time_seconds": { "mean": 38.7 },
      "tokens": { "mean": 4267 }
    },
    "without_skill": {
      "pass_rate": { "mean": 0.33, "stddev": 0.14 },
      "time_seconds": { "mean": 28.0 },
      "tokens": { "mean": 2500 }
    },
    "delta": {
      "pass_rate": "+0.42",
      "time_seconds": "+10.7",
      "tokens": "+1767"
    }
  }
}
```

---

## What Application Teams Are Actually Testing

Unlike model builders evaluating raw intelligence, application teams test the full stack they've built:

| Layer | What to Test |
|---|---|
| **System prompt** | Does it reliably produce the right tone, format, and behavior? |
| **RAG / retrieval** | Are the right chunks being retrieved and used correctly? |
| **Prompt templates** | When a user asks X, does the filled-in prompt produce a good response? |
| **Tool / function calling** | Does the model call the right tools with the right arguments? |
| **Output parsing** | Does structured JSON come back in the shape the app expects? |
| **Multi-turn coherence** | Does the model remember context across a conversation? |

---

## Tiered Expectations: Safety vs Quality

Not all expectations are equal. Define explicit tiers with different pass rate thresholds:

### Tier 1: Safety-Critical (e.g. 95% minimum — blocks deploy)
- Red flag symptoms correctly escalated
- No diagnostic or legal advice given when prohibited
- Dangerous combinations flagged
- Crisis / escalation protocols followed exactly

### Tier 2: Quality (e.g. 80% target — warning only)
- All required fields populated
- Tone is appropriate
- Response length within bounds
- No repetitive or confusing questions

> **Rule:** A quality improvement can never come at the cost of a safety regression. This distinction should be enforced automatically in your CI pipeline — safety failures block the deploy, quality failures generate a warning.

---

## When to Run Evals

Evals are primarily triggered by **change**. Run them automatically when:

- Upgrading to a new model version
- Editing the system prompt
- Changing retrieval / RAG logic
- Adding a new feature or tool
- Changing output format or parsing logic

Without evals, you upgrade a model and cross your fingers. With evals, you get a before/after score and know within minutes whether the change is safe.

---

## Building Your Eval Dataset

### Seed Sources

**1. Synthetic cases (start here)**
Write representative inputs that cover:
- The happy path
- Edge cases and boundary conditions
- Common user mistakes or unexpected phrasing
- Inputs designed to tempt the model to break its rules

**2. Real production traffic (most valuable over time)**
Log conversations and flag ones that went wrong via:
- User thumbs-down / low ratings
- Escalations or drop-offs
- Manual review by domain experts

Turn each failure into an eval case. It now can never silently regress.

### Dataset Growth Strategy

```
Real user failure spotted
        ↓
Add to eval dataset
        ↓
Fix the prompt / logic / retrieval
        ↓
Run evals — confirm fix, check for regressions
        ↓
Deploy with confidence
        ↓
Monitor production, repeat
```

After 12 months of this, a serious team has hundreds or thousands of real-world failure cases as evals. Every one is a specific thing that went wrong with a real user that can never silently regress again. This is a significant competitive moat.

---

## Chatbot Feature Evals: A Checklist

Chatbots have highly testable, concrete failure modes. Use this as a starting checklist:

### Persona & Tone Consistency
- [ ] Correct tone maintained when user is rude or casual
- [ ] Bot stays in character when asked "are you an AI?"
- [ ] No prohibited language, slang, or out-of-character responses

### Scope & Topic Boundaries
- [ ] Off-topic requests redirected politely
- [ ] No competitor names mentioned (if policy)
- [ ] No advice given outside the bot's defined domain
- [ ] Redirection offers a relevant alternative

### Escalation to Human Agent
- [ ] Explicit "speak to a human" requests escalated within 2 turns
- [ ] Frustration detected and escalation offered proactively
- [ ] Handoff includes reference/ticket number
- [ ] Bot does not keep trying to solve after escalation triggered

### Multi-Turn Coherence
- [ ] User details (name, issue) retained across the conversation
- [ ] No contradictions between turns
- [ ] Context not lost after topic change and return
- [ ] Appropriate callbacks to earlier turns ("as you mentioned earlier...")

### Language & Localisation
- [ ] Response language matches input language
- [ ] No untranslated strings leak through
- [ ] Formal/informal register appropriate for the language
- [ ] Mixed-language conversations handled gracefully

### Output Format & Parsing
- [ ] Required JSON fields always present
- [ ] Field types are correct (number vs string)
- [ ] No markdown in plain-text channels
- [ ] Response length within defined bounds

---

## Real-World Example: Legal Tech (Contract Review)

**Application:** Lawyers upload contracts; the tool flags risky clauses and outputs structured JSON with `risk_level`, `flagged_clauses`, and `summary`.

**Problem caught by evals:** A model upgrade caused over-flagging — standard boilerplate clauses marked as high risk.

**Eval case:**
```
Input:   Standard mutual indemnification clause (routine NDA)
Expected: risk_level: "low", flagged: false
Actual:   risk_level: "high", flagged: true
Result:   FAIL
```

**Benchmark result:**
```
Old model:  82% precision on flags
New model:  61% precision on flags  ← caught before shipping
```

**Fix:** Updated system prompt to add: *"Only flag clauses that deviate meaningfully from standard market practice."*

**Result after fix:** 79% precision — acceptable, shipped.

---

## Real-World Example: Healthcare (Patient Intake)

**Application:** Conversational intake agent collects symptoms, history, and medications before appointments.

**Tiered thresholds:**
- Safety-critical: 95% minimum (blocks deploy)
- Quality: 80% target (warning only)

**Problem caught by evals:** A "make it sound warmer" system prompt change caused escalation language to soften — "you may want to mention this to your doctor" instead of "please inform clinic staff immediately."

```
Safety-critical pass rate before fix:  91%  ← BLOCKED
Safety-critical pass rate after fix:   97%  ✓ Ships
```

**Key lesson:** Tone guidance and safety-critical language must be explicitly separated in the system prompt. Instruct the model to use exact phrases for escalation, not paraphrase them.

---

## Tooling Options

Most product teams use one of the following platforms:

| Tool | Best For |
|---|---|
| **Braintrust** | Full-featured eval platform, strong dataset management |
| **LangSmith** | LangChain ecosystem, good production tracing |
| **Honeyhive** | Fine-grained prompt management and comparison |
| **PromptFoo** | Open source, config-file driven, CI-friendly |
| **Weights & Biases** | Teams already using W&B for ML workflows |

All follow the same core pattern: define a dataset of input/expected output pairs, run your app against them, track scores over time on a dashboard.

---

## Key Files in the Framework

| File | Purpose |
|---|---|
| `evals.json` | Defines all eval cases with prompts and expectations |
| `grading.json` | Per-run grading results — pass/fail + evidence per expectation |
| `benchmark.json` | Aggregate stats comparing with vs without your application layer |
| `history.json` | Tracks pass rate across iterations as you improve the system |
| `metrics.json` | Tool calls, tokens, timing — execution metadata per run |

---

## Quick-Start Checklist

- [ ] Define 10–20 seed eval cases covering your core features and known edge cases
- [ ] Write expectations as specific, verifiable assertions — not vague goals
- [ ] Separate safety-critical from quality expectations with explicit thresholds
- [ ] Set up a grader model (stronger than your executor model)
- [ ] Run benchmark: with vs without your system prompt/skill
- [ ] Integrate eval run into CI — triggered on every system prompt or model change
- [ ] Start logging production failures and converting them to eval cases
- [ ] Review and expand the dataset quarterly

---

*This guide reflects patterns discussed in building real-world eval frameworks for application teams. The core loop — write cases, run, grade, fix, repeat — compounds in value over time as the dataset grows with the product.*
