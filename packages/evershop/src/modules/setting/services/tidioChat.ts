/**
 * Tidio's storefront snippet is `https://code.tidio.co/<public key>.js`.
 * Only that key is stored. A full script tag or a link to another host is
 * rejected so the page cannot load an arbitrary script.
 */

const PUBLIC_KEY = /^[a-z0-9]{20,64}$/;

export function parseTidioPublicKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text) return null;
  const fromSnippet = text.match(/code\.tidio\.co\/([a-z0-9]{20,64})\.js/i);
  const key = (fromSnippet ? fromSnippet[1] : text).toLowerCase();
  return PUBLIC_KEY.test(key) ? key : null;
}

export function tidioScriptSrc(raw: unknown): string | null {
  const key = parseTidioPublicKey(raw);
  return key ? `https://code.tidio.co/${key}.js` : null;
}

export function tidioPublicKeySaveError(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    return 'Paste the Tidio public key, or the code.tidio.co script address.';
  }
  if (!raw.trim()) return null;
  if (!parseTidioPublicKey(raw)) {
    return 'Paste the Tidio public key, or the code.tidio.co script address.';
  }
  return null;
}
