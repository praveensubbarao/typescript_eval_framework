/**
 * Eval Suite Registry
 *
 * To add a new eval suite:
 *   1. Create src/evals/<name>/<name>.evals.ts exporting an EvalSuite object
 *   2. Import it below and push it to allSuites
 *
 * No other files need to change — the Playwright test loop picks up all suites automatically.
 */

import { hubspotMobileServiceSuite } from './hubspot-mobile-service/mobile-service.evals.js';
import type { EvalSuite } from '../types/eval.types.js';

export const allSuites: EvalSuite[] = [
  hubspotMobileServiceSuite,

  // Add new suites below this line:
  // import { myNewSuite } from './my-new-suite/my-new-suite.evals.js'
  // myNewSuite,
];
