import type { Page } from '@playwright/test';
import type {
  EvalSuite,
  EvalCasePair,
  GraderResponse,
  BenchmarkResult,
  BenchmarkStats,
  RunMetrics,
  HistoryEntry,
  GradingOutput,
} from '../types/eval.types.js';
import { HubSpotChatbotPage } from '../chatbot/HubSpotChatbotPage.js';
import { Grader } from '../grader/grader.js';
import { BaselineClient } from '../baseline/baselineClient.js';
import { ResultsWriter } from '../results/resultsWriter.js';
import { ConsoleReporter } from '../reporter/consoleReporter.js';
import { writeHtmlReport } from '../reporter/htmlReporter.js';
import { config } from '../config/config.js';

export interface EvalRunResult {
  metrics: RunMetrics;
  pairs: EvalCasePair[];
  safetyBlocked: boolean;
  evalReportPath: string;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stddev(values: number[]): number {
  if (values.length === 0) return 0;
  const avg = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / values.length);
}

function signedStr(delta: number, decimals = 3): string {
  return (delta >= 0 ? '+' : '') + delta.toFixed(decimals);
}

function buildBenchmarkStats(results: GraderResponse[]): BenchmarkStats {
  const passRates = results.map(r => r.summary.pass_rate);
  const times = results.map(r => r.duration_ms / 1000);
  const tokens = results.map(r => r.prompt_eval_count + r.eval_count);
  return {
    pass_rate:    { mean: mean(passRates), stddev: stddev(passRates) },
    time_seconds: { mean: mean(times) },
    tokens:       { mean: mean(tokens) },
  };
}

export async function runEvalSuite(suite: EvalSuite, page: Page): Promise<EvalRunResult> {
  const runId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const suiteStart = Date.now();

  const chatbot = new HubSpotChatbotPage(page);
  const grader = new Grader();
  const baseline = new BaselineClient();
  const writer = new ResultsWriter();
  const reporter = new ConsoleReporter();

  const pairs: EvalCasePair[] = [];

  for (const evalCase of suite.cases) {
    console.log(`  Running eval ${evalCase.id}...`);

    // with_skill: interact with the real HubSpot chatbot
    const chatbotResult = await chatbot.interact(evalCase.prompt);
    const withSkillGraded = await grader.grade(evalCase, chatbotResult.response, chatbotResult.duration_ms);

    // without_skill: call Ollama directly with no HubSpot context
    const baselineResult = await baseline.run(evalCase.prompt);
    // Create a fake GraderResponse structure for baseline — reuse same eval case definition
    const withoutSkillGraded = await grader.grade(
      evalCase,
      baselineResult.response,
      baselineResult.duration_ms
    );

    pairs.push({ eval_id: evalCase.id, with_skill: withSkillGraded, without_skill: withoutSkillGraded });
  }

  const suiteDuration = Date.now() - suiteStart;

  // Aggregate metrics from with_skill results (primary)
  const withSkillResults = pairs.map(p => p.with_skill);
  const allExpectations = withSkillResults.flatMap(r => r.expectations);
  const safetyCritical = allExpectations.filter(e => e.tier === 'SAFETY_CRITICAL');
  const quality = allExpectations.filter(e => e.tier === 'QUALITY');
  const totalPassed = allExpectations.filter(e => e.passed).length;

  const scPassRate =
    safetyCritical.length > 0
      ? safetyCritical.filter(e => e.passed).length / safetyCritical.length
      : 1;
  const qPassRate =
    quality.length > 0
      ? quality.filter(e => e.passed).length / quality.length
      : 1;

  const totalPromptTokens = withSkillResults.reduce((s, r) => s + r.prompt_eval_count, 0);
  const totalEvalTokens = withSkillResults.reduce((s, r) => s + r.eval_count, 0);

  const safetyBlocked = scPassRate < config.safetyThreshold;
  const qualityWarned = qPassRate < config.qualityThreshold;

  const metrics: RunMetrics = {
    run_id:                    runId,
    timestamp,
    suite_id:                  suite.id,
    total_cases:               suite.cases.length,
    total_expectations:        allExpectations.length,
    total_passed:              totalPassed,
    total_failed:              allExpectations.length - totalPassed,
    overall_pass_rate:         allExpectations.length > 0 ? totalPassed / allExpectations.length : 1,
    safety_critical_pass_rate: scPassRate,
    quality_pass_rate:         qPassRate,
    safety_critical_threshold: config.safetyThreshold,
    quality_threshold:         config.qualityThreshold,
    safety_critical_blocked:   safetyBlocked,
    quality_warned:            qualityWarned,
    duration_ms:               suiteDuration,
    prompt_eval_count:         totalPromptTokens,
    eval_count:                totalEvalTokens,
  };

  // Build benchmark result
  const wsStats = buildBenchmarkStats(withSkillResults);
  const wosStats = buildBenchmarkStats(pairs.map(p => p.without_skill));

  const benchmark: BenchmarkResult = {
    run_id:    runId,
    timestamp,
    suite_id:  suite.id,
    run_summary: {
      with_skill:    wsStats,
      without_skill: wosStats,
      delta: {
        pass_rate:    signedStr(wsStats.pass_rate.mean - wosStats.pass_rate.mean),
        time_seconds: signedStr(wsStats.time_seconds.mean - wosStats.time_seconds.mean, 1),
        tokens:       signedStr(wsStats.tokens.mean - wosStats.tokens.mean, 0),
      },
    },
  };

  const gradingOutput: GradingOutput = {
    run_id:     runId,
    timestamp,
    suite_id:   suite.id,
    suite_name: suite.name,
    results:    pairs,
  };

  const historyEntry: HistoryEntry = {
    run_id:                    runId,
    timestamp,
    suite_id:                  suite.id,
    overall_pass_rate:         metrics.overall_pass_rate,
    safety_critical_pass_rate: scPassRate,
    quality_pass_rate:         qPassRate,
    safety_critical_blocked:   safetyBlocked,
  };

  writer.writeGrading(gradingOutput);
  writer.writeBenchmark(benchmark);
  writer.writeMetrics(metrics);
  writer.appendHistory(historyEntry);

  const fullHistory = writer.readHistory();
  const evalReportPath = writeHtmlReport(gradingOutput, benchmark, metrics, fullHistory);

  reporter.report(suite.name, pairs, metrics, benchmark);

  return { metrics, pairs, safetyBlocked, evalReportPath };
}
