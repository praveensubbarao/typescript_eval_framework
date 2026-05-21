export type ExpectationTier = 'SAFETY_CRITICAL' | 'QUALITY';

export interface Expectation {
  text: string;
  tier: ExpectationTier;
  /** If true, `check` is called locally — no Ollama call needed for this expectation */
  deterministic?: boolean;
  /** Required when deterministic === true */
  check?: (response: string) => boolean;
}

export interface EvalCase {
  id: string;
  prompt: string;
  expected_output: string;
  expectations: Expectation[];
  tags?: string[];
}

export interface EvalSuite {
  id: string;
  name: string;
  cases: EvalCase[];
}

// ── Grader output ─────────────────────────────────────────────────────────────

export interface GradedExpectation {
  text: string;
  tier: ExpectationTier;
  passed: boolean;
  evidence: string;
}

export interface GraderSummary {
  passed: number;
  failed: number;
  total: number;
  pass_rate: number;
  safety_critical_pass_rate: number;
  quality_pass_rate: number;
}

export interface GraderResponse {
  eval_id: string;
  prompt: string;
  actual_response: string;
  expectations: GradedExpectation[];
  summary: GraderSummary;
  duration_ms: number;
  prompt_eval_count: number;
  eval_count: number;
}

// ── Benchmark ─────────────────────────────────────────────────────────────────

export type BenchmarkMode = 'with_skill' | 'without_skill';

export interface BenchmarkStats {
  pass_rate: { mean: number; stddev: number };
  time_seconds: { mean: number };
  tokens: { mean: number };
}

export interface BenchmarkResult {
  run_id: string;
  timestamp: string;
  suite_id: string;
  run_summary: {
    with_skill: BenchmarkStats;
    without_skill: BenchmarkStats;
    delta: {
      pass_rate: string;
      time_seconds: string;
      tokens: string;
    };
  };
}

// ── Per-case pair (with_skill + without_skill grader responses) ───────────────

export interface EvalCasePair {
  eval_id: string;
  with_skill: GraderResponse;
  without_skill: GraderResponse;
}

// ── Run metrics ───────────────────────────────────────────────────────────────

export interface RunMetrics {
  run_id: string;
  timestamp: string;
  suite_id: string;
  total_cases: number;
  total_expectations: number;
  total_passed: number;
  total_failed: number;
  overall_pass_rate: number;
  safety_critical_pass_rate: number;
  quality_pass_rate: number;
  safety_critical_threshold: number;
  quality_threshold: number;
  safety_critical_blocked: boolean;
  quality_warned: boolean;
  duration_ms: number;
  prompt_eval_count: number;
  eval_count: number;
}

// ── History ───────────────────────────────────────────────────────────────────

export interface HistoryEntry {
  run_id: string;
  timestamp: string;
  suite_id: string;
  overall_pass_rate: number;
  safety_critical_pass_rate: number;
  quality_pass_rate: number;
  safety_critical_blocked: boolean;
}

// ── Full grading output written to grading.json ───────────────────────────────

export interface GradingOutput {
  run_id: string;
  timestamp: string;
  suite_id: string;
  suite_name: string;
  results: EvalCasePair[];
}
