import 'dotenv/config';

export interface AppConfig {
  hubspotChatbotUrl: string;
  ollamaHost: string;
  graderModel: string;
  baselineModel: string;
  safetyThreshold: number;
  qualityThreshold: number;
  resultsDir: string;
}

export const config: AppConfig = {
  hubspotChatbotUrl: process.env['HUBSPOT_CHATBOT_URL'] ?? '',
  ollamaHost: process.env['OLLAMA_HOST'] ?? 'http://localhost:11434',
  graderModel: process.env['GRADER_MODEL'] ?? 'llama3.2:3b',
  baselineModel: process.env['BASELINE_MODEL'] ?? 'llama3.2:3b',
  safetyThreshold: Number(process.env['SAFETY_THRESHOLD'] ?? '0.95'),
  qualityThreshold: Number(process.env['QUALITY_THRESHOLD'] ?? '0.80'),
  resultsDir: process.env['RESULTS_DIR'] ?? 'results',
};
