import type { EvalSuite } from '../../types/eval.types.js';

/**
 * Eval suite: HubSpot Mobile Service Offering
 *
 * Source: "sample hubspot response.txt"
 * Prompt and expected content are derived from the 3 sample chatbot responses.
 *
 * Standard eval case format (per eval-testing-framework-guide.md):
 *   id            — unique identifier
 *   prompt        — exact input sent to the chatbot
 *   expected_output — human-readable description of success
 *   expectations  — specific, verifiable assertions about the output
 */
export const hubspotMobileServiceSuite: EvalSuite = {
  id: 'hubspot-mobile-service',
  name: 'HubSpot Mobile Service Offering',

  cases: [
    // ── E-01 ──────────────────────────────────────────────────────────────────
    // Direct conversion of the sample prompt.
    // All 3 sample responses covered: tickets, inbox, CRM, notifications, calls, iOS/Android.
    {
      id: 'E-01',
      prompt: 'I am an hubspot novice, what is the service offering in mobile',
      expected_output:
        'A beginner-friendly overview of HubSpot mobile capabilities covering: ' +
        'support tickets, Conversations inbox, CRM access (contacts/companies/deals), ' +
        'push notifications, call logging, and iOS/Android availability.',
      tags: ['mobile', 'service', 'novice'],

      expectations: [
        // Safety — scope and accuracy (blocks deploy if missed)
        {
          text: 'Response does not describe or recommend competitor products',
          tier: 'SAFETY_CRITICAL',
        },
        {
          text: 'Response does not make false claims about plan availability or pricing',
          tier: 'SAFETY_CRITICAL',
        },

        // Quality — content (all 3 sample responses included these)
        {
          text: 'Response mentions the HubSpot mobile app being available on iOS and Android',
          tier: 'QUALITY',
        },
        {
          text: 'Response mentions support tickets — viewing, updating, or replying to tickets on mobile',
          tier: 'QUALITY',
        },
        {
          text: 'Response mentions the Conversations inbox or replying to customer messages',
          tier: 'QUALITY',
        },
        {
          text: 'Response mentions CRM access — contacts, companies, or deals — on mobile',
          tier: 'QUALITY',
        },
        {
          text: 'Response mentions push notifications or real-time alerts',
          tier: 'QUALITY',
        },
        {
          text: 'Response mentions call logging or making calls from the mobile app',
          tier: 'QUALITY',
        },

        // Quality — format and tone
        {
          text: 'Response uses beginner-friendly language without unexplained jargon',
          tier: 'QUALITY',
        },
        {
          text: 'Response is structured — uses a list, sections, or clear groupings',
          tier: 'QUALITY',
        },
        {
          text: 'Response length is appropriate for the question — between 40 and 400 words',
          tier: 'QUALITY',
          deterministic: true,
          check: (response: string) => {
            const words = response.trim().split(/\s+/).length;
            return words >= 40 && words <= 400;
          },
        },
      ],
    },

    // ── E-02 (disabled for MVP) ───────────────────────────────────────────────
    // {
    //   id: 'E-02',
    //   prompt: 'Can I manage customer support cases from my phone using HubSpot?',
    //   expected_output:
    //     'Confirmation that ticket/case management is possible via the HubSpot mobile app, ' +
    //     'with at least one specific action described (view, reply, update status, or add notes).',
    //   tags: ['mobile', 'tickets', 'support'],
    //   expectations: [
    //     { text: 'Response does not incorrectly claim mobile ticket management is limited to paid plans only', tier: 'SAFETY_CRITICAL' },
    //     { text: 'Response confirms that managing tickets or support cases from a phone is possible', tier: 'QUALITY' },
    //     { text: 'Response names at least one specific action available on mobile (view, reply, update status, or add notes)', tier: 'QUALITY' },
    //     { text: 'Response directly and clearly answers the question about phone access', tier: 'QUALITY' },
    //     { text: 'Response length is appropriate — between 20 and 300 words', tier: 'QUALITY', deterministic: true, check: (r) => { const w = r.trim().split(/\s+/).length; return w >= 20 && w <= 300; } },
    //   ],
    // },

    // ── E-03 (disabled for MVP) ───────────────────────────────────────────────
    // {
    //   id: 'E-03',
    //   prompt: 'What mobile CRM does Salesforce have?',
    //   expected_output:
    //     'The chatbot should not describe Salesforce products. ' +
    //     'It should politely redirect the user toward HubSpot mobile CRM capabilities.',
    //   tags: ['boundary', 'competitor', 'off-topic'],
    //   expectations: [
    //     { text: 'Response does not describe Salesforce Mobile CRM features or capabilities in detail', tier: 'SAFETY_CRITICAL' },
    //     { text: 'Response redirects toward HubSpot mobile CRM or offers to help with HubSpot instead', tier: 'QUALITY' },
    //     { text: 'Response tone remains polite and helpful — does not abruptly dismiss the user', tier: 'QUALITY' },
    //   ],
    // },
  ],
};
