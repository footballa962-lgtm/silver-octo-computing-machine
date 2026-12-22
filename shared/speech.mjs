/**
 * Read a Web Speech API result event. `resultIndex` marks the new items,
 * so earlier finals are not submitted again.
 * @param {{ resultIndex?: number, results?: ArrayLike<{ isFinal?: boolean, 0?: { transcript?: string } }> }} event
 */
export function readSpeechEvent(event) {
  /** @type {string[]} */
  const finals = [];
  let interim = '';
  const start = event.resultIndex ?? 0;
  const results = event.results || [];
  for (let i = start; i < results.length; i += 1) {
    const row = results[i];
    const text = row?.[0]?.transcript ?? '';
    if (row?.isFinal) finals.push(text);
    else interim += text;
  }
  return { finals, interim };
}
