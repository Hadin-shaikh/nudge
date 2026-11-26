/**
 * Mock AI module for Day 1 parallel development of src/options/ and src/content/.
 */

/**
 * Generate Nudge cards from page text and user settings.
 * @param {string} text
 * @param {Record<string, any>} [settings]
 * @returns {Promise<Array<{ id: string, title: string, summary: string, actionLabel: string }>>}
 */
export async function getCards(text, settings = {}) {
  const preview = (text || '').trim().slice(0, 80);
  return [
    {
      id: 'mock-card-1',
      title: 'Key Takeaway',
      summary: preview ? `Summary for: "${preview}"` : 'No text provided.',
      actionLabel: 'Explain',
    },
  ];
}

/**
 * Explain a specific Nudge card in more detail.
 * @param {{ id: string, title: string, summary: string }} card
 * @param {Record<string, any>} [settings]
 * @returns {Promise<{ id: string, explanation: string }>}
 */
export async function explainCard(card, settings = {}) {
  return {
    id: card?.id ?? 'mock-card-1',
    explanation: `Mock explanation for "${card?.title ?? 'Untitled'}" (mode: ${settings?.mode ?? 'default'}).`,
  };
}
