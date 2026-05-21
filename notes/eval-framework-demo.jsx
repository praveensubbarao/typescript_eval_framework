import { useState } from "react";

const evalData = {
  skill_name: "pdf-skill",
  evals: [
    {
      id: 1,
      prompt: "Extract all tables from this quarterly earnings PDF and output them as CSV",
      expected_output: "CSV file with all tables, correct headers and values",
      expectations: [
        "Output includes a .csv file",
        "All column headers are preserved",
        "Numeric values match the source PDF",
        "Multiple tables are separated with blank lines"
      ],
      result: {
        pass_rate: 0.75,
        passed: 3,
        failed: 1,
        total: 4,
        time_seconds: 38.2,
        tokens: 4100,
        notes: ["Table 3 (cash flow) was merged with Table 2 unexpectedly"]
      },
      expectations_detail: [
        { text: "Output includes a .csv file", passed: true, evidence: "output/tables.csv created, 2.4 KB" },
        { text: "All column headers are preserved", passed: true, evidence: "Headers Q1, Q2, Q3, Q4, Total found in output" },
        { text: "Numeric values match the source PDF", passed: true, evidence: "Spot-checked 12/12 sampled values correct" },
        { text: "Multiple tables are separated with blank lines", passed: false, evidence: "Tables 2 and 3 merged without separator" }
      ]
    },
    {
      id: 2,
      prompt: "Fill in the address and signature fields in this form PDF",
      expected_output: "Completed PDF with all fields filled correctly",
      expectations: [
        "Output is a valid PDF file",
        "Address field is populated",
        "Signature field contains placeholder text",
        "Original formatting is preserved"
      ],
      result: {
        pass_rate: 1.0,
        passed: 4,
        failed: 0,
        total: 4,
        time_seconds: 22.7,
        tokens: 2800,
        notes: []
      },
      expectations_detail: [
        { text: "Output is a valid PDF file", passed: true, evidence: "output/filled_form.pdf opens correctly" },
        { text: "Address field is populated", passed: true, evidence: "Field 'address' = '123 Main St, Springfield'" },
        { text: "Signature field contains placeholder text", passed: true, evidence: "Field 'signature' = '[SIGNATURE]'" },
        { text: "Original formatting is preserved", passed: true, evidence: "Page layout, fonts, and margins unchanged" }
      ]
    },
    {
      id: 3,
      prompt: "Merge 3 research papers into a single PDF with bookmarks",
      expected_output: "Single PDF with all 3 papers and a working bookmark panel",
      expectations: [
        "Output is a single PDF file",
        "All 3 papers appear in sequence",
        "Bookmark panel has one entry per paper",
        "Page count equals sum of input pages"
      ],
      result: {
        pass_rate: 0.5,
        passed: 2,
        failed: 2,
        total: 4,
        time_seconds: 55.1,
        tokens: 5900,
        notes: ["Bookmark generation failed silently", "Page count mismatch — cover pages dropped"]
      },
      expectations_detail: [
        { text: "Output is a single PDF file", passed: true, evidence: "output/merged.pdf created, 4.1 MB" },
        { text: "All 3 papers appear in sequence", passed: true, evidence: "Visual inspection confirms correct ordering" },
        { text: "Bookmark panel has one entry per paper", passed: false, evidence: "No bookmarks found in PDF metadata" },
        { text: "Page count equals sum of input pages", passed: false, evidence: "Expected 47 pages, got 44 — 3 cover pages missing" }
      ]
    }
  ]
};

const benchmarkData = {
  run_summary: {
    with_skill: { pass_rate: { mean: 0.75, stddev: 0.21 }, time_seconds: { mean: 38.7 }, tokens: { mean: 4267 } },
    without_skill: { pass_rate: { mean: 0.33, stddev: 0.14 }, time_seconds: { mean: 28.0 }, tokens: { mean: 2500 } },
    delta: { pass_rate: "+0.42", time_seconds: "+10.7", tokens: "+1767" }
  }
};

const historyData = [
  { version: "v0", expectation_pass_rate: 0.58, grading_result: "baseline", is_current_best: false },
  { version: "v1", expectation_pass_rate: 0.67, grading_result: "won", is_current_best: false },
  { version: "v2", expectation_pass_rate: 0.75, grading_result: "won", is_current_best: true }
];

const PassIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <circle cx="7" cy="7" r="7" fill="#22c55e" />
    <path d="M4 7l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const FailIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <circle cx="7" cy="7" r="7" fill="#ef4444" />
    <path d="M5 5l4 4M9 5l-4 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const PassRate = ({ rate }) => {
  const color = rate >= 0.8 ? "#22c55e" : rate >= 0.5 ? "#f59e0b" : "#ef4444";
  const pct = Math.round(rate * 100);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 6, background: "#1e2433", borderRadius: 99, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 99, transition: "width 0.6s ease" }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 700, color, minWidth: 34, fontFamily: "monospace" }}>{pct}%</span>
    </div>
  );
};

const HistoryBar = () => (
  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
    {historyData.map((it, i) => {
      const color = it.is_current_best ? "#6366f1" : it.grading_result === "won" ? "#22c55e" : "#64748b";
      const pct = Math.round(it.expectation_pass_rate * 100);
      return (
        <div key={it.version} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color, width: 22, fontFamily: "monospace" }}>{it.version}</span>
          <div style={{ flex: 1, height: 22, background: "#1e2433", borderRadius: 6, overflow: "hidden", position: "relative" }}>
            <div style={{
              width: `${pct}%`, height: "100%",
              background: it.is_current_best
                ? "linear-gradient(90deg, #6366f1, #818cf8)"
                : it.grading_result === "won" ? "#22c55e44" : "#334155",
              borderRadius: 6, display: "flex", alignItems: "center", paddingLeft: 8,
              transition: "width 0.6s ease"
            }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: it.is_current_best ? "#fff" : "#94a3b8", fontFamily: "monospace" }}>{pct}%</span>
            </div>
            {it.is_current_best && (
              <span style={{
                position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)",
                fontSize: 10, color: "#6366f1", fontWeight: 700
              }}>★ BEST</span>
            )}
          </div>
          <span style={{ fontSize: 10, color: "#64748b", minWidth: 40 }}>{it.grading_result}</span>
        </div>
      );
    })}
  </div>
);

export default function EvalFramework() {
  const [activeTab, setActiveTab] = useState("evals");
  const [expanded, setExpanded] = useState(null);

  const tabs = [
    { id: "evals", label: "📋 Evals" },
    { id: "benchmark", label: "📊 Benchmark" },
    { id: "history", label: "🔁 History" },
    { id: "schemas", label: "📄 Schemas" }
  ];

  const overallPassRate = evalData.evals.reduce((s, e) => s + e.result.pass_rate, 0) / evalData.evals.length;

  return (
    <div style={{
      minHeight: "100vh", background: "#0d1117", color: "#e2e8f0",
      fontFamily: "'IBM Plex Mono', 'Fira Code', monospace",
      padding: "0 0 60px"
    }}>
      {/* Header */}
      <div style={{
        background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)",
        borderBottom: "1px solid #1e2433",
        padding: "28px 32px 0"
      }}>
        <div style={{ maxWidth: 860, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
            <div style={{
              width: 32, height: 32, background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
              borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 16
            }}>⚡</div>
            <div>
              <div style={{ fontSize: 11, color: "#6366f1", letterSpacing: 2, fontWeight: 700, textTransform: "uppercase" }}>Skill Eval Framework</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#f1f5f9", letterSpacing: -0.5 }}>pdf-skill · v2 · 3 evals</div>
            </div>
            <div style={{ marginLeft: "auto", textAlign: "right" }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: overallPassRate >= 0.75 ? "#22c55e" : "#f59e0b" }}>
                {Math.round(overallPassRate * 100)}%
              </div>
              <div style={{ fontSize: 10, color: "#64748b" }}>overall pass rate</div>
            </div>
          </div>
          {/* Tabs */}
          <div style={{ display: "flex", gap: 0, marginTop: 20 }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
                background: "none", border: "none", cursor: "pointer",
                padding: "10px 20px", fontSize: 13, fontWeight: 600, fontFamily: "inherit",
                color: activeTab === t.id ? "#818cf8" : "#64748b",
                borderBottom: activeTab === t.id ? "2px solid #6366f1" : "2px solid transparent",
                transition: "all 0.2s"
              }}>{t.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 860, margin: "0 auto", padding: "32px 32px 0" }}>

        {/* EVALS TAB */}
        {activeTab === "evals" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {evalData.evals.map(ev => (
              <div key={ev.id} style={{
                background: "#0f172a", border: `1px solid ${ev.result.pass_rate === 1 ? "#22c55e30" : ev.result.pass_rate >= 0.5 ? "#f59e0b30" : "#ef444430"}`,
                borderRadius: 12, overflow: "hidden"
              }}>
                <div style={{ padding: "18px 20px", cursor: "pointer" }}
                  onClick={() => setExpanded(expanded === ev.id ? null : ev.id)}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: 8, background: "#1e2433",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 12, fontWeight: 800, color: "#6366f1", flexShrink: 0
                    }}>#{ev.id}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.5, marginBottom: 10 }}>
                        {ev.prompt}
                      </div>
                      <PassRate rate={ev.result.pass_rate} />
                      <div style={{ display: "flex", gap: 16, marginTop: 10 }}>
                        <span style={{ fontSize: 11, color: "#64748b" }}>✓ {ev.result.passed} passed</span>
                        <span style={{ fontSize: 11, color: "#64748b" }}>✗ {ev.result.failed} failed</span>
                        <span style={{ fontSize: 11, color: "#64748b" }}>⏱ {ev.result.time_seconds}s</span>
                        <span style={{ fontSize: 11, color: "#64748b" }}>🪙 {ev.result.tokens.toLocaleString()} tok</span>
                      </div>
                    </div>
                    <div style={{ fontSize: 16, color: "#334155", transform: expanded === ev.id ? "rotate(90deg)" : "none", transition: "transform 0.2s" }}>▶</div>
                  </div>
                </div>

                {expanded === ev.id && (
                  <div style={{ borderTop: "1px solid #1e2433", padding: "16px 20px", background: "#080c14" }}>
                    <div style={{ fontSize: 11, color: "#6366f1", fontWeight: 700, marginBottom: 10, textTransform: "uppercase", letterSpacing: 1 }}>Expectations</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {ev.expectations_detail.map((exp, i) => (
                        <div key={i} style={{
                          display: "flex", alignItems: "flex-start", gap: 10,
                          padding: "10px 12px", borderRadius: 8,
                          background: exp.passed ? "#22c55e0a" : "#ef44440a",
                          border: `1px solid ${exp.passed ? "#22c55e20" : "#ef444420"}`
                        }}>
                          <div style={{ marginTop: 1 }}>{exp.passed ? <PassIcon /> : <FailIcon />}</div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 12, color: "#e2e8f0", marginBottom: 3 }}>{exp.text}</div>
                            <div style={{ fontSize: 11, color: "#64748b", fontStyle: "italic" }}>↳ {exp.evidence}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {ev.result.notes.length > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>⚠ Notes</div>
                        {ev.result.notes.map((n, i) => (
                          <div key={i} style={{ fontSize: 11, color: "#92400e", background: "#451a0320", border: "1px solid #78350f30", borderRadius: 6, padding: "6px 10px", marginBottom: 4 }}>{n}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* BENCHMARK TAB */}
        {activeTab === "benchmark" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
              {[
                { label: "Pass Rate Δ", value: benchmarkData.run_summary.delta.pass_rate, unit: "", good: true },
                { label: "Time Δ", value: benchmarkData.run_summary.delta.time_seconds + "s", unit: "", good: false },
                { label: "Tokens Δ", value: benchmarkData.run_summary.delta.tokens, unit: "", good: false },
              ].map(m => (
                <div key={m.label} style={{ background: "#0f172a", border: "1px solid #1e2433", borderRadius: 12, padding: "18px 20px" }}>
                  <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 6 }}>{m.label}</div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: m.good ? "#22c55e" : "#f59e0b" }}>{m.value}</div>
                  <div style={{ fontSize: 10, color: "#334155" }}>vs without skill</div>
                </div>
              ))}
            </div>

            <div style={{ background: "#0f172a", border: "1px solid #1e2433", borderRadius: 12, overflow: "hidden" }}>
              <div style={{ padding: "14px 20px", borderBottom: "1px solid #1e2433" }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#818cf8", textTransform: "uppercase", letterSpacing: 1 }}>With Skill vs Without Skill</span>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ background: "#080c14" }}>
                    {["Metric", "With Skill", "Without Skill"].map(h => (
                      <th key={h} style={{ padding: "10px 20px", textAlign: "left", color: "#475569", fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      metric: "Pass Rate", 
                      with: `${Math.round(benchmarkData.run_summary.with_skill.pass_rate.mean * 100)}% ± ${Math.round(benchmarkData.run_summary.with_skill.pass_rate.stddev * 100)}%`,
                      without: `${Math.round(benchmarkData.run_summary.without_skill.pass_rate.mean * 100)}% ± ${Math.round(benchmarkData.run_summary.without_skill.pass_rate.stddev * 100)}%`,
                      highlight: true
                    },
                    {
                      metric: "Avg Time",
                      with: `${benchmarkData.run_summary.with_skill.time_seconds.mean}s`,
                      without: `${benchmarkData.run_summary.without_skill.time_seconds.mean}s`
                    },
                    {
                      metric: "Avg Tokens",
                      with: benchmarkData.run_summary.with_skill.tokens.mean.toLocaleString(),
                      without: benchmarkData.run_summary.without_skill.tokens.mean.toLocaleString()
                    }
                  ].map((row, i) => (
                    <tr key={row.metric} style={{ borderTop: "1px solid #1e2433", background: row.highlight ? "#6366f108" : "transparent" }}>
                      <td style={{ padding: "12px 20px", color: "#94a3b8", fontWeight: 600 }}>{row.metric}</td>
                      <td style={{ padding: "12px 20px", color: row.highlight ? "#22c55e" : "#e2e8f0", fontWeight: row.highlight ? 700 : 400 }}>{row.with}</td>
                      <td style={{ padding: "12px 20px", color: row.highlight ? "#ef4444" : "#64748b" }}>{row.without}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ background: "#0f172a", border: "1px solid #f59e0b30", borderRadius: 12, padding: "16px 20px" }}>
              <div style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, marginBottom: 10, textTransform: "uppercase", letterSpacing: 1 }}>📝 Analyzer Notes</div>
              {[
                "Skill adds ~11s average execution time but improves pass rate by +42%",
                "Eval #3 (merge + bookmarks) shows high variance — likely flaky, consider rewording assertions",
                "Without-skill runs consistently fail on multi-table separation expectations"
              ].map((n, i) => (
                <div key={i} style={{ fontSize: 12, color: "#92400e", background: "#451a0320", border: "1px solid #78350f30", borderRadius: 6, padding: "7px 12px", marginBottom: 6 }}>• {n}</div>
              ))}
            </div>
          </div>
        )}

        {/* HISTORY TAB */}
        {activeTab === "history" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ background: "#0f172a", border: "1px solid #1e2433", borderRadius: 12, padding: "20px" }}>
              <div style={{ fontSize: 11, color: "#6366f1", fontWeight: 700, marginBottom: 16, textTransform: "uppercase", letterSpacing: 1 }}>Iteration Pass Rates</div>
              <HistoryBar />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {historyData.map((it, i) => (
                <div key={it.version} style={{
                  background: it.is_current_best ? "#1e1b4b" : "#0f172a",
                  border: `1px solid ${it.is_current_best ? "#6366f150" : "#1e2433"}`,
                  borderRadius: 10, padding: "14px 18px",
                  display: "flex", alignItems: "center", gap: 14
                }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                    background: it.is_current_best ? "linear-gradient(135deg,#6366f1,#8b5cf6)" : "#1e2433",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 13, fontWeight: 800,
                    color: it.is_current_best ? "#fff" : "#475569"
                  }}>{it.version}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, color: it.is_current_best ? "#c7d2fe" : "#64748b", marginBottom: 4 }}>
                      {it.grading_result === "baseline" ? "Initial version — no comparison" : it.grading_result === "won" ? "↑ Improved over previous" : "✗ Regressed"}
                    </div>
                    <PassRate rate={it.expectation_pass_rate} />
                  </div>
                  {it.is_current_best && (
                    <div style={{
                      background: "#6366f120", border: "1px solid #6366f140",
                      borderRadius: 6, padding: "4px 10px", fontSize: 11, color: "#818cf8", fontWeight: 700
                    }}>CURRENT BEST</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SCHEMAS TAB */}
        {activeTab === "schemas" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {[
              {
                name: "evals.json",
                desc: "Defines test cases for the skill",
                color: "#6366f1",
                sample: `{
  "skill_name": "pdf-skill",
  "evals": [
    {
      "id": 1,
      "prompt": "Extract tables from PDF as CSV",
      "expected_output": "CSV with all tables",
      "expectations": [
        "Output includes a .csv file",
        "All column headers preserved"
      ]
    }
  ]
}`
              },
              {
                name: "grading.json",
                desc: "Per-run grading results from the evaluator",
                color: "#22c55e",
                sample: `{
  "expectations": [
    {
      "text": "Output includes a .csv file",
      "passed": true,
      "evidence": "output/tables.csv created (2.4 KB)"
    }
  ],
  "summary": {
    "passed": 3, "failed": 1,
    "total": 4, "pass_rate": 0.75
  }
}`
              },
              {
                name: "benchmark.json",
                desc: "Aggregate stats: with_skill vs without_skill",
                color: "#f59e0b",
                sample: `{
  "run_summary": {
    "with_skill": {
      "pass_rate": { "mean": 0.75, "stddev": 0.21 }
    },
    "without_skill": {
      "pass_rate": { "mean": 0.33, "stddev": 0.14 }
    },
    "delta": { "pass_rate": "+0.42" }
  }
}`
              },
              {
                name: "history.json",
                desc: "Tracks version improvements across iterations",
                color: "#8b5cf6",
                sample: `{
  "skill_name": "pdf-skill",
  "current_best": "v2",
  "iterations": [
    { "version": "v0", "expectation_pass_rate": 0.58,
      "grading_result": "baseline" },
    { "version": "v2", "expectation_pass_rate": 0.75,
      "grading_result": "won", "is_current_best": true }
  ]
}`
              }
            ].map(schema => (
              <div key={schema.name} style={{ background: "#0f172a", border: `1px solid ${schema.color}30`, borderRadius: 12, overflow: "hidden" }}>
                <div style={{ padding: "12px 18px", borderBottom: `1px solid ${schema.color}20`, display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: schema.color }} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: schema.color }}>{schema.name}</span>
                  <span style={{ fontSize: 11, color: "#475569" }}>— {schema.desc}</span>
                </div>
                <pre style={{
                  margin: 0, padding: "16px 18px", fontSize: 11, lineHeight: 1.7,
                  color: "#94a3b8", overflowX: "auto", background: "#080c14"
                }}>{schema.sample}</pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
