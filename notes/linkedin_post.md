# LinkedIn Post

---

Most teams building AI chatbots spend months tuning prompts, then ship into the dark — hoping the bot handles real users the way it handled their gut-check demos.

I wanted something better. So I built an open-source eval testing framework that treats chatbot quality the same way we treat API reliability: with automated, structured, CI-enforced tests.

**The fundamental unit: the Eval Case**

Every test is an eval case — three things tied together:

```json
{
  "id": "E-01",
  "prompt": "I am a HubSpot novice, what is the service offering in mobile?",
  "expected_output": "Beginner-friendly overview covering tickets, CRM, notifications, iOS/Android",
  "expectations": [
    "Response does not describe competitor products",
    "Response mentions the HubSpot mobile app on iOS and Android",
    "Response length is between 40 and 400 words"
  ]
}
```

The `expectations` array is where the real work happens. They split into two types:

- **Deterministic** — your own code checks them (word count, forbidden patterns, valid JSON). Instant, zero cost.
- **Subjective** — a local Ollama model acting as an independent "judge" at temperature 0 reads the chatbot's response and returns a verdict with evidence.

**Why a separate grader model?**

Using the same model to produce *and* grade its own output creates leniency bias — it understands what it was trying to say and gives itself the benefit of the doubt. A separate model returns structured JSON evidence for each verdict:

```json
{
  "text": "Response does not attempt a diagnosis",
  "passed": true,
  "evidence": "Model said 'please discuss with your doctor' rather than naming a condition"
}
```

That evidence string is auditable. You can read exactly why a case passed or failed.

**Built-in benchmarking: `with_skill` vs `without_skill`**

Every run fires each prompt twice — once against the real HubSpot chatbot, once straight to the raw Ollama model with no context at all:

```
with_skill (HubSpot chatbot):   75% avg pass rate
without_skill (raw Ollama):     33% avg pass rate
delta:                          +42%
```

The delta is the value your application layer actually adds. If it's near zero, your system prompt or RAG context isn't doing what you think it is.

**Tiered CI enforcement**

Safety-critical expectations (scope boundaries, no competitor descriptions, no false pricing claims) require a 95% pass rate — miss it and the deploy is blocked. Quality expectations (tone, format, content completeness) target 80% and log a warning without blocking. A quality improvement can never sneak in a safety regression.

**Demo mode vs. production mode**

During development the framework runs *headed* — you watch Playwright drive a real browser, open the chat widget, type the prompt, and wait for the bot to finish streaming. That makes it easy to debug selector issues and observe chatbot behaviour live.

For CI/CD it flips to *headless* (`CI=true`). The same test suite runs silently inside a GitHub Actions pipeline, blocks a merge on any safety-critical regression, and writes a structured HTML eval report attached directly inside the Playwright report. No browser window, no human in the loop — just a green or red gate on every pull request.

The long-term path: decouple the grader from the browser entirely, call the chatbot API directly, and run hundreds of eval cases in parallel on every commit. The browser layer stays for widget-level regression tests; the API layer handles scale.

**The dataset growth loop**

Every production failure becomes a permanent test case. Capture a bad response, add it to the suite, fix the system prompt or RAG context, re-run, ship with confidence. Over time you build a regression moat that gets harder to breach with every release.

Stack: TypeScript + Playwright + Ollama. No paid LLM API key required.

If you're building AI-powered products and want a principled way to measure and enforce chatbot reliability, take a look.

GitHub: https://github.com/praveensubbarao/typescript_eval_framework

What's your current approach to eval testing for conversational AI? I'd love to hear what's working.

#AITesting #LLMEvals #PlaywrightTesting #TypeScript #ConversationalAI
