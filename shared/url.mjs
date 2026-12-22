/**
 * Accept http(s) URLs and bare hosts. Reject every other scheme.
 * @param {string} raw
 */
export function normalizeHttpUrl(raw) {
  let value = String(raw ?? '').trim().replace(/^["']|["']$/g, '');
  if (!value) throw new Error('Missing URL');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('That address is not a valid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed');
  }
  return url.href;
}
