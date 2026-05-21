import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';

export default defineConfig({
  testDir: 'tests',

  // Evals are slow: chatbot widget load + round-trip + Ollama grading per case
  timeout: 300_000,
  expect: { timeout: 30_000 },

  // Sequential — concurrent sessions hitting the chatbot would interleave conversations
  workers: 1,
  fullyParallel: false,

  retries: 1,

  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'playwright-report/results.json' }],
  ],

  use: {
    baseURL: process.env['HUBSPOT_CHATBOT_URL'] ?? 'https://app.hubspot.com',

    // Headless in CI; headed locally so you can watch interactions
    headless: !!process.env['CI'],

    // Keep noise low — screenshots and traces only on failure
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',

    // These cover chatbot widget load and bot response wait times
    actionTimeout: 30_000,
    navigationTimeout: 30_000,
  },

  projects: [
    {
      name: 'chatbot-eval',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
