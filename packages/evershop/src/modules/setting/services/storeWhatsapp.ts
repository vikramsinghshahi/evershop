/**
 * The storefront WhatsApp button opens `https://wa.me/<digits>` in a new
 * window. Only a country-code number, or a wa.me / api.whatsapp.com link for
 * that number, is accepted. Anything else stays off the page.
 */

const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

function digitsOf(source: string): string {
  return source.replace(/\D/g, '');
}

function digitsFromWhatsappUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  if (host !== 'wa.me' && host !== 'api.whatsapp.com') return null;
  const fromQuery = url.searchParams.get('phone') ?? '';
  const fromPath = decodeURIComponent(url.pathname.replace(/^\/+/, '').split('/')[0] ?? '');
  return digitsOf(fromQuery || fromPath) || null;
}

/**
 * Digits only, country code included, 8 to 15 digits, no leading zero.
 * Empty means the button is hidden.
 */
export function parseStoreWhatsapp(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text) return null;

  let digits: string | null;
  if (/^https?:\/\//i.test(text)) {
    digits = digitsFromWhatsappUrl(text);
  } else if (/[a-z]/i.test(text)) {
    digits = null;
  } else {
    digits = digitsOf(text) || null;
  }

  if (!digits || digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) {
    return null;
  }
  if (digits.startsWith('0')) return null;
  return digits;
}

export function storeWhatsappHref(raw: unknown): string | null {
  const digits = parseStoreWhatsapp(raw);
  return digits ? `https://wa.me/${digits}` : null;
}

export function storeWhatsappSaveError(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    return 'Enter the WhatsApp Business number with country code, for example 919876543210.';
  }
  if (!raw.trim()) return null;
  if (!parseStoreWhatsapp(raw)) {
    return 'Enter the WhatsApp Business number with country code, for example 919876543210.';
  }
  return null;
}
