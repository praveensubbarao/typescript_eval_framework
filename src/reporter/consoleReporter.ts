import type { EvalCasePair, RunMetrics, BenchmarkResult } from '../types/eval.types.js';
import { config } from '../config/config.js';

const SEP = '─'.repeat(72);

function pct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function signedPct(delta: number): string {
  const sign = delta >= 0 ? '+' : '';
  return `${sign}${(delta * 100).toFixed(1)}%`;
}

function pad(str: string, width: number): string {
  return str.padEnd(width);
}

export class ConsoleReporter {
  report(
    suiteName: string,
    pairs: EvalCasePair[],
    metrics: RunMetrics,
    benchmark: BenchmarkResult
  ): void {
    console.log(`\n${SEP}`);
    console.log(`  EVAL SUITE : ${suiteName}`);
    console.log(`  Run ID     : ${metrics.run_id}`);
    console.log(`  Timestamp  : ${metrics.timestamp}`);
    console.log(SEP);

    // ── Per-case results (with_skill) ────────────────────────────────────────
    for (const pair of pairs) {
      const r = pair.with_skill;
      const icon = r.summary.failed === 0 ? 'PASS' : 'FAIL';
      console.log(`\n  [${icon}] ${r.eval_id}  (with HubSpot)  ${r.summary.passed}/${r.summary.total} passed`);

      for (const exp of r.expectations) {
        const mark = exp.passed ? ' OK ' : 'FAIL';
        console.log(`    [${mark}] [${exp.tier}] ${exp.text}`);
        if (!exp.passed) {
          console.log(`           Evidence: ${exp.evidence}`);
        }
      }

      // Brief baseline comparison
      const b = pair.without_skill;
      const delta = r.summary.pass_rate - b.summary.pass_rate;
      console.log(
        `         Baseline (no HubSpot): ${pct(b.summary.pass_rate)} — delta: ${signedPct(delta)}`
      );
    }

    // ── Summary ──────────────────────────────────────────────────────────────
    console.log(`\n${SEP}`);
    console.log('  RESULTS SUMMARY');
    console.log(`  ${pad('Overall pass rate:', 36)} ${pct(metrics.overall_pass_rate)}`);
    console.log(
      `  ${pad('Safety-critical pass rate:', 36)} ${pct(metrics.safety_critical_pass_rate)}  (threshold: ${pct(config.safetyThreshold)})`
    );
    console.log(
      `  ${pad('Quality pass rate:', 36)} ${pct(metrics.quality_pass_rate)}  (threshold: ${pct(config.qualityThreshold)})`
    );
    console.log(`  ${pad('Total duration:', 36)} ${(metrics.duration_ms / 1000).toFixed(1)}s`);
    console.log(
      `  ${pad('Ollama tokens (prompt / generated):', 36)} ${metrics.prompt_eval_count} / ${metrics.eval_count}`
    );

    // ── Benchmark table ───────────────────────────────────────────────────────
    console.log(`\n${SEP}`);
    console.log('  BENCHMARK: with HubSpot  vs  baseline (no HubSpot context)');
    console.log(`\n  ${pad('Metric', 28)} ${pad('With HubSpot', 16)} ${pad('Baseline', 16)} Delta`);
    console.log(`  ${pad('', 28).replace(/ /g, '-')} ${pad('', 16).replace(/ /g, '-')} ${pad('', 16).replace(/ /g, '-')} -----`);

    const ws = benchmark.run_summary.with_skill;
    const wos = benchmark.run_summary.without_skill;
    const d = benchmark.run_summary.delta;

    console.log(
      `  ${pad('Pass rate (mean)', 28)} ${pad(pct(ws.pass_rate.mean), 16)} ${pad(pct(wos.pass_rate.mean), 16)} ${d.pass_rate}`
    );
    console.log(
      `  ${pad('Pass rate (stddev)', 28)} ${pad(pct(ws.pass_rate.stddev), 16)} ${pad(pct(wos.pass_rate.stddev), 16)}`
    );
    console.log(
      `  ${pad('Time per case (s)', 28)} ${pad(ws.time_seconds.mean.toFixed(1) + 's', 16)} ${pad(wos.time_seconds.mean.toFixed(1) + 's', 16)} ${d.time_seconds}`
    );
    console.log(
      `  ${pad('Tokens per case (mean)', 28)} ${pad(String(Math.round(ws.tokens.mean)), 16)} ${pad(String(Math.round(wos.tokens.mean)), 16)} ${d.tokens}`
    );

    // ── Tier banners ──────────────────────────────────────────────────────────
    console.log('');
    if (metrics.safety_critical_blocked) {
      console.log(`  !! BLOCKED !! Safety-critical pass rate ${pct(metrics.safety_critical_pass_rate)} is below threshold ${pct(config.safetyThreshold)}.`);
      console.log('               Review SAFETY_CRITICAL failures above before deploying.');
    }
    if (metrics.quality_warned) {
      console.log(`  ** WARNING ** Quality pass rate ${pct(metrics.quality_pass_rate)} is below threshold ${pct(config.qualityThreshold)}.`);
      console.log('               Review QUALITY failures. Deploy can proceed but improvement is recommended.');
    }
    if (!metrics.safety_critical_blocked && !metrics.quality_warned) {
      console.log('  All thresholds met. Safe to deploy.');
    }
    console.log(`${SEP}\n`);
  }
}
