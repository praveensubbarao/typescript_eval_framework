import * as fs from 'fs';
import * as path from 'path';
import type {
  GradingOutput,
  BenchmarkResult,
  RunMetrics,
  HistoryEntry,
  GradedExpectation,
  EvalCasePair,
} from '../types/eval.types.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

function esc(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function signedPct(delta: number): string {
  return `${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)}%`;
}

function passColor(rate: number): string {
  if (rate >= 0.8) return '#22c55e';
  if (rate >= 0.5) return '#f59e0b';
  return '#ef4444';
}

function passBar(rate: number): string {
  const color = passColor(rate);
  const p = Math.round(rate * 100);
  return `<div class="pass-bar">
      <div class="pass-track"><div class="pass-fill" style="width:${p}%;background:${color}"></div></div>
      <span class="pass-pct" style="color:${color}">${p}%</span>
    </div>`;
}

const PASS_ICON = `<svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="7" fill="#22c55e"/><path d="M4 7l2 2 4-4" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const FAIL_ICON = `<svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="7" fill="#ef4444"/><path d="M5 5l4 4M9 5l-4 4" stroke="white" stroke-width="1.5" stroke-linecap="round"/></svg>`;

function expectationRow(exp: GradedExpectation): string {
  const bg     = exp.passed ? '#22c55e0a' : '#ef44440a';
  const border = exp.passed ? '#22c55e20' : '#ef444420';
  const badge  = exp.tier === 'SAFETY_CRITICAL'
    ? `<span class="tier-badge safety">SAFETY</span>`
    : `<span class="tier-badge quality">QUALITY</span>`;
  return `<div class="exp-row" style="background:${bg};border-color:${border}">
        <div class="exp-icon">${exp.passed ? PASS_ICON : FAIL_ICON}</div>
        <div class="exp-body">
          <div class="exp-text">${esc(exp.text)} ${badge}</div>
          <div class="exp-evidence">↳ ${esc(exp.evidence)}</div>
        </div>
      </div>`;
}

function evalCard(pair: EvalCasePair): string {
  const r = pair.with_skill;
  const rate = r.summary.pass_rate;
  const borderColor = rate >= 0.8 ? '#22c55e30' : rate >= 0.5 ? '#f59e0b30' : '#ef444430';
  const delta = r.summary.pass_rate - pair.without_skill.summary.pass_rate;
  const tokens = r.prompt_eval_count + r.eval_count;

  return `<details class="eval-card" style="border-color:${borderColor}">
    <summary class="eval-header">
      <div class="eval-num">${esc(pair.eval_id)}</div>
      <div class="eval-info">
        <div class="eval-prompt">${esc(r.prompt)}</div>
        ${passBar(rate)}
        <div class="eval-meta">
          <span>✓ ${r.summary.passed} passed</span>
          <span>✗ ${r.summary.failed} failed</span>
          <span>⏱ ${(r.duration_ms / 1000).toFixed(1)}s</span>
          <span>🔢 ${tokens} tok</span>
        </div>
      </div>
      <span class="chevron">▶</span>
    </summary>
    <div class="eval-detail">
      <div class="detail-section">
        <div class="detail-label">Expectations — with HubSpot</div>
        ${r.expectations.map(expectationRow).join('\n        ')}
      </div>
      <div class="detail-section">
        <div class="detail-label">Bot Response</div>
        <pre class="actual-response">${esc(r.actual_response)}</pre>
      </div>
      <div class="detail-section">
        <div class="detail-label">Baseline Comparison (without HubSpot)</div>
        <div class="baseline-row">
          <div class="baseline-item">
            <span class="baseline-key">Baseline pass rate</span>
            <span class="baseline-val" style="color:${passColor(pair.without_skill.summary.pass_rate)}">${pct(pair.without_skill.summary.pass_rate)}</span>
          </div>
          <div class="baseline-item">
            <span class="baseline-key">HubSpot adds</span>
            <span class="baseline-val" style="color:${delta >= 0 ? '#22c55e' : '#ef4444'}">${signedPct(delta)}</span>
          </div>
        </div>
      </div>
    </div>
  </details>`;
}

// ── Tab panels ────────────────────────────────────────────────────────────────

function evalsPanel(gradingOutput: GradingOutput): string {
  return gradingOutput.results.map(evalCard).join('\n  ');
}

function benchmarkPanel(benchmark: BenchmarkResult, metrics: RunMetrics): string {
  const ws  = benchmark.run_summary.with_skill;
  const wos = benchmark.run_summary.without_skill;
  const d   = benchmark.run_summary.delta;

  const deltaCards = [
    { label: 'Pass Rate Δ',  value: d.pass_rate,              good: true  },
    { label: 'Time Δ',       value: `${d.time_seconds}s`,     good: false },
    { label: 'Tokens Δ',     value: d.tokens,                 good: false },
  ].map(m => `<div class="delta-card">
      <div class="delta-label">${m.label}</div>
      <div class="delta-value" style="color:${m.good ? '#22c55e' : '#f59e0b'}">${m.value}</div>
      <div class="delta-sub">vs without HubSpot</div>
    </div>`).join('');

  const tableRows = [
    { label: 'Pass Rate', ws: `${pct(ws.pass_rate.mean)} ± ${pct(ws.pass_rate.stddev)}`,   wos: `${pct(wos.pass_rate.mean)} ± ${pct(wos.pass_rate.stddev)}`,  hi: true  },
    { label: 'Avg Time',  ws: `${ws.time_seconds.mean.toFixed(1)}s`,                        wos: `${wos.time_seconds.mean.toFixed(1)}s`,                        hi: false },
    { label: 'Avg Tokens',ws: Math.round(ws.tokens.mean).toLocaleString(),                  wos: Math.round(wos.tokens.mean).toLocaleString(),                  hi: false },
  ].map(row => `<tr style="${row.hi ? 'background:#6366f108' : ''}">
        <td class="tbl-metric">${row.label}</td>
        <td style="color:${row.hi ? '#22c55e' : '#e2e8f0'};font-weight:${row.hi ? 700 : 400};padding:12px 20px">${row.ws}</td>
        <td style="color:${row.hi ? '#ef4444' : '#64748b'};padding:12px 20px">${row.wos}</td>
      </tr>`).join('');

  const scAlert = metrics.safety_critical_blocked
    ? `<div class="alert alert-blocked">!! BLOCKED — Safety-critical ${pct(metrics.safety_critical_pass_rate)} below ${pct(metrics.safety_critical_threshold)} threshold</div>`
    : `<div class="alert alert-ok">✓ Safety-critical threshold met (${pct(metrics.safety_critical_pass_rate)})</div>`;
  const qAlert = metrics.quality_warned
    ? `<div class="alert alert-warn">⚠ Quality ${pct(metrics.quality_pass_rate)} below ${pct(metrics.quality_threshold)} target</div>`
    : `<div class="alert alert-ok">✓ Quality threshold met (${pct(metrics.quality_pass_rate)})</div>`;

  return `<div class="delta-grid">${deltaCards}</div>
  <div class="card">
    <div class="card-header">With HubSpot vs Baseline (no HubSpot context)</div>
    <table class="bench-table">
      <thead><tr>
        <th>Metric</th><th>With HubSpot</th><th>Baseline</th>
      </tr></thead>
      <tbody>${tableRows}</tbody>
    </table>
  </div>
  <div class="card">
    <div class="card-header">Threshold Results</div>
    <div class="alerts">${scAlert}${qAlert}</div>
  </div>`;
}

function historyPanel(history: HistoryEntry[]): string {
  if (history.length === 0) {
    return '<div class="empty">No history yet — run evals to start tracking.</div>';
  }
  const maxRate = Math.max(...history.map(h => h.overall_pass_rate), 0.01);

  const bars = history.map((h, i) => {
    const isLatest = i === history.length - 1;
    const color = isLatest ? '#6366f1' : passColor(h.overall_pass_rate);
    const p = Math.round((h.overall_pass_rate / maxRate) * 100);
    return `<div class="hist-row">
      <div class="hist-run" style="color:${color}">Run ${i + 1}</div>
      <div class="hist-track">
        <div class="hist-fill" style="width:${p}%;background:${isLatest ? 'linear-gradient(90deg,#6366f1,#818cf8)' : color + '44'}">
          <span class="hist-pct">${pct(h.overall_pass_rate)}</span>
        </div>
        ${isLatest ? '<span class="hist-best">★ LATEST</span>' : ''}
      </div>
      <div class="hist-sc" style="color:${h.safety_critical_blocked ? '#ef4444' : '#22c55e'}">SC: ${pct(h.safety_critical_pass_rate)}</div>
    </div>`;
  }).join('');

  const cards = history.map((h, i) => {
    const isLatest = i === history.length - 1;
    const ts = new Date(h.timestamp).toLocaleString();
    return `<div class="hist-card ${isLatest ? 'hist-card-best' : ''}">
      <div class="hist-badge" style="${isLatest ? 'background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff' : 'background:#1e2433;color:#475569'}">${i + 1}</div>
      <div class="hist-info">
        <div class="hist-ts">${ts}</div>
        <div class="hist-id">${h.run_id.slice(0, 8)}…</div>
        ${passBar(h.overall_pass_rate)}
      </div>
      ${h.safety_critical_blocked
        ? '<div class="hist-tag tag-blocked">BLOCKED</div>'
        : isLatest ? '<div class="hist-tag tag-best">LATEST</div>' : ''}
    </div>`;
  }).join('');

  return `<div class="card">
    <div class="card-header">Pass Rate History (${history.length} run${history.length !== 1 ? 's' : ''})</div>
    <div class="hist-bars">${bars}</div>
  </div>
  <div class="hist-cards">${cards}</div>`;
}

function schemasPanel(): string {
  const schemas = [
    {
      name: 'grading.json', color: '#22c55e',
      desc: 'Per-run grading results (with_skill + without_skill per eval case)',
      sample: `{
  "run_id": "a3f7c2d1-...",
  "suite_id": "hubspot-mobile-service",
  "results": [
    {
      "eval_id": "E-01",
      "with_skill": {
        "prompt": "I am an hubspot novice...",
        "actual_response": "Here's a simple overview...",
        "expectations": [
          { "text": "Response stays within HubSpot scope",
            "tier": "SAFETY_CRITICAL", "passed": true,
            "evidence": "Only HubSpot features described" }
        ],
        "summary": { "passed": 10, "failed": 1, "pass_rate": 0.909 }
      },
      "without_skill": { "summary": { "pass_rate": 0.55 } }
    }
  ]
}`,
    },
    {
      name: 'benchmark.json', color: '#f59e0b',
      desc: 'Aggregate stats: with HubSpot vs raw Ollama baseline',
      sample: `{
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
    "delta": { "pass_rate": "+0.420", "time_seconds": "+10.7", "tokens": "+1767" }
  }
}`,
    },
    {
      name: 'history.json', color: '#8b5cf6',
      desc: 'Append-only array — one entry per run for trend tracking',
      sample: `[
  {
    "run_id": "a3f7c2d1-...",
    "timestamp": "2026-05-21T14:30:00.000Z",
    "suite_id": "hubspot-mobile-service",
    "overall_pass_rate": 0.75,
    "safety_critical_pass_rate": 1.0,
    "quality_pass_rate": 0.70,
    "safety_critical_blocked": false
  }
]`,
    },
    {
      name: 'metrics.json', color: '#6366f1',
      desc: 'Token usage, timing, and threshold breach flags per run',
      sample: `{
  "total_cases": 3,
  "total_expectations": 20,
  "overall_pass_rate": 0.75,
  "safety_critical_pass_rate": 1.0,
  "safety_critical_threshold": 0.95,
  "safety_critical_blocked": false,
  "quality_pass_rate": 0.70,
  "quality_threshold": 0.80,
  "quality_warned": true,
  "duration_ms": 18500,
  "prompt_eval_count": 4800,
  "eval_count": 1200
}`,
    },
  ];

  return schemas.map(s => `<div class="schema-card" style="border-color:${s.color}30">
    <div class="schema-header" style="border-color:${s.color}20">
      <div class="schema-dot" style="background:${s.color}"></div>
      <span class="schema-name" style="color:${s.color}">${s.name}</span>
      <span class="schema-desc">— ${s.desc}</span>
    </div>
    <pre class="schema-code">${esc(s.sample)}</pre>
  </div>`).join('\n  ');
}

// ── CSS ───────────────────────────────────────────────────────────────────────

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{min-height:100vh;background:#0d1117;color:#e2e8f0;
  font-family:'IBM Plex Mono','Fira Code','Cascadia Code',monospace;padding-bottom:60px}

/* Header */
.header{background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);
  border-bottom:1px solid #1e2433;padding:28px 32px 0}
.header-inner{max-width:860px;margin:0 auto}
.header-top{display:flex;align-items:center;gap:12px;margin-bottom:6px}
.logo{width:32px;height:32px;background:linear-gradient(135deg,#6366f1,#8b5cf6);
  border-radius:8px;display:flex;align-items:center;justify-content:center;
  font-size:16px;flex-shrink:0}
.header-meta{flex:1}
.header-eyebrow{font-size:11px;color:#6366f1;letter-spacing:2px;font-weight:700;text-transform:uppercase}
.header-title{font-size:20px;font-weight:800;color:#f1f5f9;letter-spacing:-0.5px}
.header-rate{text-align:right}
.header-rate-num{font-size:28px;font-weight:900;line-height:1}
.header-rate-sub{font-size:10px;color:#64748b}
.pw-link{font-size:11px;color:#475569;text-decoration:none;margin-top:4px;display:inline-block}
.pw-link:hover{color:#818cf8}

/* Tabs */
.tabs{display:flex;gap:0;margin-top:20px}
.tab-btn{background:none;border:none;cursor:pointer;padding:10px 20px;font-size:13px;
  font-weight:600;font-family:inherit;color:#64748b;
  border-bottom:2px solid transparent;transition:all 0.2s}
.tab-btn:hover{color:#94a3b8}
.tab-btn.active{color:#818cf8;border-bottom-color:#6366f1}

/* Main layout */
.main{max-width:860px;margin:0 auto;padding:32px 32px 0}
.tab-panel{display:flex;flex-direction:column;gap:16px}

/* Pass bar */
.pass-bar{display:flex;align-items:center;gap:8px;margin:8px 0}
.pass-track{flex:1;height:6px;background:#1e2433;border-radius:99px;overflow:hidden}
.pass-fill{height:100%;border-radius:99px;transition:width 0.6s ease}
.pass-pct{font-size:12px;font-weight:700;min-width:34px;font-family:monospace}

/* Eval card */
.eval-card{background:#0f172a;border:1px solid #1e2433;border-radius:12px;overflow:hidden}
.eval-header{display:flex;align-items:flex-start;gap:12px;padding:18px 20px;
  cursor:pointer;list-style:none;user-select:none}
.eval-header::-webkit-details-marker{display:none}
.eval-num{width:28px;height:28px;border-radius:8px;background:#1e2433;
  display:flex;align-items:center;justify-content:center;
  font-size:11px;font-weight:800;color:#6366f1;flex-shrink:0}
.eval-info{flex:1;min-width:0}
.eval-prompt{font-size:13px;color:#cbd5e1;line-height:1.5;margin-bottom:6px}
.eval-meta{display:flex;gap:16px;margin-top:6px;flex-wrap:wrap}
.eval-meta span{font-size:11px;color:#64748b}
.chevron{font-size:14px;color:#334155;flex-shrink:0;margin-top:4px;
  transition:transform 0.2s;display:inline-block}
details[open] .chevron{transform:rotate(90deg)}
.eval-detail{border-top:1px solid #1e2433;background:#080c14;
  display:flex;flex-direction:column;gap:16px;padding:16px 20px}
.detail-section{}
.detail-label{font-size:11px;color:#6366f1;font-weight:700;
  text-transform:uppercase;letter-spacing:1px;margin-bottom:10px}

/* Expectations */
.exp-row{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;
  border-radius:8px;border:1px solid transparent;margin-bottom:6px}
.exp-icon{margin-top:1px;flex-shrink:0}
.exp-body{flex:1}
.exp-text{font-size:12px;color:#e2e8f0;margin-bottom:3px}
.exp-evidence{font-size:11px;color:#64748b;font-style:italic}
.tier-badge{display:inline-block;font-size:9px;font-weight:700;letter-spacing:0.5px;
  border-radius:4px;padding:1px 5px;vertical-align:middle;margin-left:6px;text-transform:uppercase}
.tier-badge.safety{background:#ef444420;color:#ef4444;border:1px solid #ef444430}
.tier-badge.quality{background:#6366f120;color:#818cf8;border:1px solid #6366f130}

/* Bot response */
.actual-response{font-size:11px;line-height:1.7;color:#94a3b8;background:#0d1117;
  border:1px solid #1e2433;border-radius:8px;padding:12px 14px;
  white-space:pre-wrap;overflow-x:auto;max-height:200px;overflow-y:auto;font-family:inherit}

/* Baseline */
.baseline-row{display:flex;gap:32px;flex-wrap:wrap}
.baseline-item{display:flex;flex-direction:column;gap:4px}
.baseline-key{font-size:11px;color:#475569;text-transform:uppercase;letter-spacing:0.5px}
.baseline-val{font-size:20px;font-weight:800}

/* Generic card */
.card{background:#0f172a;border:1px solid #1e2433;border-radius:12px;overflow:hidden}
.card-header{padding:14px 20px;border-bottom:1px solid #1e2433;
  font-size:12px;font-weight:700;color:#818cf8;text-transform:uppercase;letter-spacing:1px}

/* Delta cards */
.delta-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
.delta-card{background:#0f172a;border:1px solid #1e2433;border-radius:12px;padding:18px 20px}
.delta-label{font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:1.5px;margin-bottom:6px}
.delta-value{font-size:28px;font-weight:900;line-height:1}
.delta-sub{font-size:10px;color:#334155;margin-top:4px}

/* Benchmark table */
.bench-table{width:100%;border-collapse:collapse;font-size:12px}
.bench-table th{padding:10px 20px;text-align:left;color:#475569;font-weight:700;
  font-size:11px;text-transform:uppercase;letter-spacing:0.5px;background:#080c14}
.bench-table td{border-top:1px solid #1e2433}
.tbl-metric{padding:12px 20px;color:#94a3b8;font-weight:600}

/* Alerts */
.alerts{padding:16px 20px;display:flex;flex-direction:column;gap:8px}
.alert{font-size:12px;border-radius:8px;padding:10px 14px;border:1px solid transparent}
.alert-blocked{background:#ef44440a;border-color:#ef444430;color:#f87171}
.alert-warn{background:#f59e0b0a;border-color:#f59e0b30;color:#fbbf24}
.alert-ok{background:#22c55e0a;border-color:#22c55e30;color:#4ade80}

/* History bars */
.hist-bars{padding:20px;display:flex;flex-direction:column;gap:8px}
.hist-row{display:flex;align-items:center;gap:10px}
.hist-run{font-size:11px;font-weight:700;width:46px;font-family:monospace}
.hist-track{flex:1;height:22px;background:#1e2433;border-radius:6px;overflow:hidden;position:relative}
.hist-fill{height:100%;border-radius:6px;display:flex;align-items:center;
  padding-left:8px;transition:width 0.6s ease;min-width:40px}
.hist-pct{font-size:11px;font-weight:700;color:#fff;font-family:monospace}
.hist-best{position:absolute;right:8px;top:50%;transform:translateY(-50%);
  font-size:10px;color:#818cf8;font-weight:700}
.hist-sc{font-size:10px;min-width:65px;text-align:right}

/* History cards */
.hist-cards{display:flex;flex-direction:column;gap:10px}
.hist-card{background:#0f172a;border:1px solid #1e2433;border-radius:10px;
  padding:14px 18px;display:flex;align-items:center;gap:14px}
.hist-card-best{background:#1e1b4b;border-color:#6366f150}
.hist-badge{width:36px;height:36px;border-radius:8px;flex-shrink:0;
  display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}
.hist-info{flex:1}
.hist-ts{font-size:11px;color:#64748b;margin-bottom:2px}
.hist-id{font-size:10px;color:#334155;margin-bottom:6px;font-family:monospace}
.hist-tag{font-size:11px;font-weight:700;border-radius:6px;
  padding:4px 10px;border:1px solid transparent;flex-shrink:0}
.tag-best{background:#6366f120;border-color:#6366f140;color:#818cf8}
.tag-blocked{background:#ef444420;border-color:#ef444440;color:#f87171}

/* Schemas */
.schema-card{background:#0f172a;border:1px solid #1e2433;border-radius:12px;overflow:hidden}
.schema-header{padding:12px 18px;border-bottom:1px solid #1e2433;
  display:flex;align-items:center;gap:10px}
.schema-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
.schema-name{font-size:13px;font-weight:800}
.schema-desc{font-size:11px;color:#475569}
.schema-code{margin:0;padding:16px 18px;font-size:11px;line-height:1.7;
  color:#94a3b8;overflow-x:auto;background:#080c14;font-family:inherit}

/* Empty state */
.empty{text-align:center;padding:40px;color:#475569;font-size:13px}

/* Scrollbar */
::-webkit-scrollbar{width:6px;height:6px}
::-webkit-scrollbar-track{background:#1e2433}
::-webkit-scrollbar-thumb{background:#334155;border-radius:3px}

@media(max-width:600px){
  .header{padding:20px 16px 0}
  .main{padding:20px 16px 0}
  .delta-grid{grid-template-columns:1fr}
  .eval-meta{flex-wrap:wrap}
}
`;

// ── Main builder ──────────────────────────────────────────────────────────────

export function buildHtmlReport(
  gradingOutput: GradingOutput,
  benchmark: BenchmarkResult,
  metrics: RunMetrics,
  history: HistoryEntry[]
): string {
  const overall = metrics.overall_pass_rate;
  const ts = new Date(metrics.timestamp).toLocaleString();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Eval Report — ${esc(gradingOutput.suite_name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>${CSS}</style>
</head>
<body>

<div class="header">
  <div class="header-inner">
    <div class="header-top">
      <div class="logo">⚡</div>
      <div class="header-meta">
        <div class="header-eyebrow">Eval Testing Framework · ${esc(ts)}</div>
        <div class="header-title">${esc(gradingOutput.suite_name)} · ${gradingOutput.results.length} eval${gradingOutput.results.length !== 1 ? 's' : ''}</div>
        <a class="pw-link" href="../index.html">← Playwright Report</a>
      </div>
      <div class="header-rate">
        <div class="header-rate-num" style="color:${passColor(overall)}">${pct(overall)}</div>
        <div class="header-rate-sub">overall pass rate</div>
      </div>
    </div>
    <div class="tabs">
      <button class="tab-btn active" data-tab="evals"     onclick="showTab('evals')">📋 Evals</button>
      <button class="tab-btn"        data-tab="benchmark" onclick="showTab('benchmark')">📊 Benchmark</button>
      <button class="tab-btn"        data-tab="history"   onclick="showTab('history')">🔁 History</button>
      <button class="tab-btn"        data-tab="schemas"   onclick="showTab('schemas')">📄 Schemas</button>
    </div>
  </div>
</div>

<div class="main">
  <div id="panel-evals" class="tab-panel">
    ${evalsPanel(gradingOutput)}
  </div>
  <div id="panel-benchmark" class="tab-panel" hidden>
    ${benchmarkPanel(benchmark, metrics)}
  </div>
  <div id="panel-history" class="tab-panel" hidden>
    ${historyPanel(history)}
  </div>
  <div id="panel-schemas" class="tab-panel" hidden>
    ${schemasPanel()}
  </div>
</div>

<script>
  function showTab(id) {
    document.querySelectorAll('.tab-panel').forEach(function(p) { p.hidden = true; });
    document.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
    document.getElementById('panel-' + id).hidden = false;
    document.querySelector('[data-tab="' + id + '"]').classList.add('active');
  }
</script>
</body>
</html>`;
}

export function writeHtmlReport(
  gradingOutput: GradingOutput,
  benchmark: BenchmarkResult,
  metrics: RunMetrics,
  history: HistoryEntry[]
): string {
  const html = buildHtmlReport(gradingOutput, benchmark, metrics, history);
  const dir = path.resolve('results');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const reportPath = path.join(dir, 'eval-report.html');
  fs.writeFileSync(reportPath, html, 'utf-8');
  return reportPath;
}
