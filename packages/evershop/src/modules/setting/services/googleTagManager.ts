/**
 * Google Tag Manager container ids look like `GTM-5L6ZH2HZ`. Only that id is
 * stored. A pasted snippet is reduced to the id. Analytics (`G-`) and Ads
 * (`AW-`) ids are rejected so they stay in their own fields.
 */

const CONTAINER_ID = /^GTM-[A-Z0-9]+$/;

export function parseGtmContainerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text) return null;
  const fromSnippet = text.match(/[?&]id=(GTM-[A-Za-z0-9]+)/i);
  const id = (fromSnippet ? fromSnippet[1] : text).toUpperCase();
  if (!id.startsWith('GTM-')) return null;
  return CONTAINER_ID.test(id) ? id : null;
}

export function gtmContainerSaveError(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    return 'Enter a Tag Manager container id such as GTM-5L6ZH2HZ.';
  }
  if (!raw.trim()) return null;
  if (/^(G-|AW-)/i.test(raw.trim())) {
    return 'Enter a Tag Manager container id such as GTM-5L6ZH2HZ.';
  }
  if (!parseGtmContainerId(raw)) {
    return 'Enter a Tag Manager container id such as GTM-5L6ZH2HZ.';
  }
  return null;
}
