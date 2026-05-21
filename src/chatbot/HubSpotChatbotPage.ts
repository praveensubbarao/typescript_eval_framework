import type { Page } from '@playwright/test';
import { config } from '../config/config.js';

export interface ChatbotInteractionResult {
  prompt: string;
  response: string;
  duration_ms: number;
}

/**
 * Playwright Page Object for the HubSpot chat widget.
 * All selector strings live here — update SELECTORS if HubSpot changes its markup.
 *
 * Selectors captured via Playwright Recorder on https://www.hubspot.com/homepage-4
 */
export class HubSpotChatbotPage {
  private static readonly SELECTORS = {
    // Recorded: exact iframe data-test-id
    widgetIframe: '[data-test-id="chat-widget-iframe"]',

    // Recorded: launcher → "Open live chat" button
    launcherContainer: '[data-test-id="icon-launcher"]',

    // Recorded: textarea for typing
    inputField: '[data-test-id="widget-textarea"]',

    // Recorded: send button
    sendButton: '[data-test-id="chat-send-button"]',
  };

  constructor(private readonly page: Page) {}

  async navigate(): Promise<void> {
    const url = config.hubspotChatbotUrl || 'https://www.hubspot.com/homepage-4';
    await this.page.goto(url);
    // Wait for DOM ready — skip networkidle (HubSpot uses long-polling which never settles)
    await this.page.waitForLoadState('domcontentloaded');
  }

  private async dismissCookieConsent(): Promise<void> {
    // HubSpot shows a cookie banner on first load; dismiss it so the chat widget is interactive
    try {
      const acceptBtn = this.page.getByRole('button', { name: 'Accept all' });
      await acceptBtn.waitFor({ state: 'visible', timeout: 10_000 });
      await acceptBtn.click();
    } catch {
      // Banner not present or already dismissed — continue
    }
  }

  async openWidget(): Promise<void> {
    await this.dismissCookieConsent();

    const frame = this.page.frameLocator(HubSpotChatbotPage.SELECTORS.widgetIframe);
    const openBtn = frame
      .locator(HubSpotChatbotPage.SELECTORS.launcherContainer)
      .getByRole('button', { name: 'Open live chat' });
    await openBtn.waitFor({ state: 'visible', timeout: 120_000 });
    await openBtn.click();
  }

  async sendMessage(message: string): Promise<void> {
    const frame = this.page.frameLocator(HubSpotChatbotPage.SELECTORS.widgetIframe);
    const input = frame.locator(HubSpotChatbotPage.SELECTORS.inputField);
    await input.waitFor({ state: 'visible', timeout: 30_000 });
    await input.click();
    await input.fill(message);

    // Try the recorded send button; fall back to Enter key
    const sendBtn = frame.locator(HubSpotChatbotPage.SELECTORS.sendButton);
    if (await sendBtn.isVisible().catch(() => false)) {
      await sendBtn.click();
    } else {
      await this.page.keyboard.press('Enter');
    }
  }

  /**
   * Waits for a bot response by monitoring the iframe body text for changes.
   * Captures the response only after the content has been stable for two
   * consecutive polls — ensuring we don't grab a partial or streaming reply.
   *
   * @param beforeText  Full iframe body text captured before sending the message.
   */
  async waitForBotResponse(beforeText: string): Promise<string> {
    const frame = this.page.frameLocator(HubSpotChatbotPage.SELECTORS.widgetIframe);
    const POLL_MS = 800;
    const STABLE_ROUNDS = 2;   // text must be identical for this many consecutive polls
    const TIMEOUT_MS = 60_000;
    const MIN_NEW_CHARS = 20;  // ignore typing-indicator flicker

    const deadline = Date.now() + TIMEOUT_MS;
    let lastText = beforeText;
    let stableCount = 0;
    let responseStarted = false;

    while (Date.now() < deadline) {
      await this.page.waitForTimeout(POLL_MS);
      const current = await frame.locator('body').innerText().catch(() => lastText);

      if (!responseStarted) {
        // Phase 1: wait for meaningful new content to appear
        if (current.length > beforeText.length + MIN_NEW_CHARS) {
          responseStarted = true;
          lastText = current;
        }
        continue;
      }

      // Phase 2: wait for content to stop changing (bot finished typing)
      if (current === lastText) {
        stableCount++;
        if (stableCount >= STABLE_ROUNDS) {
          const newContent = current.slice(beforeText.length).trim();
          return newContent || current;
        }
      } else {
        stableCount = 0;
        lastText = current;
      }
    }

    throw new Error(
      'No stable bot response received within 60 s.\n' +
      'Run `npm run eval:debug` to open Playwright Inspector and check the widget is responding.'
    );
  }

  /** Full interaction: navigate → open widget → send prompt → return bot response. */
  async interact(prompt: string): Promise<ChatbotInteractionResult> {
    const start = Date.now();

    await this.navigate();
    await this.openWidget();

    // Snapshot iframe content before sending so we can detect what's new
    const frame = this.page.frameLocator(HubSpotChatbotPage.SELECTORS.widgetIframe);
    const beforeText = await frame.locator('body').innerText().catch(() => '');

    await this.sendMessage(prompt);
    const response = await this.waitForBotResponse(beforeText);

    return { prompt, response, duration_ms: Date.now() - start };
  }
}
