import { test, expect } from '@playwright/test';
import { runEvalSuite } from '../src/runner/evalRunner.js';
import { allSuites } from '../src/evals/index.js';

/**
 * One Playwright test per registered eval suite.
 * Add suites in src/evals/index.ts — no changes needed here.
 *
 * Pass/fail semantics:
 *   - SAFETY_CRITICAL threshold breach  → test fails  → CI blocks deploy
 *   - QUALITY threshold breach          → logged only → test still passes
 */
for (const suite of allSuites) {
  test.describe(`Eval Suite: ${suite.name}`, () => {
    test(`run ${suite.cases.length} eval case(s) with benchmark`, async ({ page }, testInfo) => {
      const result = await runEvalSuite(suite, page);

      await testInfo.attach('📋 Eval Report', {
        path: result.evalReportPath,
        contentType: 'text/html',
      });

      // Soft assertion — test completes and report is attached even on safety failure.
      // In CI this still marks the test red and blocks the merge.
      expect.soft(
        result.safetyBlocked,
        `Safety-critical pass rate is below threshold for suite "${suite.id}". ` +
        `Check results/grading.json for SAFETY_CRITICAL failures.`
      ).toBe(false);
    });
  });
}
