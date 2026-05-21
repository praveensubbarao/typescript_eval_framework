import { Ollama } from 'ollama';
import { config } from '../config/config.js';

const SYSTEM_PROMPT = 'You are a helpful assistant. Answer the user\'s question clearly and concisely.';

/**
 * Calls the local Ollama model directly with no HubSpot context.
 * This is the "without_skill" pass — used to measure the value the HubSpot
 * chatbot layer adds vs a raw LLM with no product knowledge.
 */
export class BaselineClient {
  private client: Ollama;

  constructor() {
    this.client = new Ollama({ host: config.ollamaHost });
  }

  async run(prompt: string): Promise<{ response: string; duration_ms: number; prompt_eval_count: number; eval_count: number }> {
    const start = Date.now();

    const result = await this.client.chat({
      model: config.baselineModel,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      options: { temperature: 0 },
    });

    return {
      response:          result.message.content,
      duration_ms:       Date.now() - start,
      prompt_eval_count: result.prompt_eval_count ?? 0,
      eval_count:        result.eval_count ?? 0,
    };
  }
}
