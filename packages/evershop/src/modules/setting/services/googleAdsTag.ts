/**
 * Google Ads id and conversion-label checks shared by the admin save, the
 * storefront tag, and the order-confirmation event. A value that fails these
 * checks is not stored and is not interpolated into the gtag bootstrap.
 */

const ADS_ID_PATTERN = /^AW-\d{6,20}$/;
const CONVERSION_LABEL_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const TRANSACTION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Payment statuses that must not be reported as a purchase conversion. */
const UNCOUNTED_PAYMENT = new Set([
  'failed',
  'canceled',
  'cancelled',
  'refunded',
  'void',
  'voided',
  'denied'
]);

export type GoogleAdsConversionEvent = {
  adsId: string;
  sendTo: string;
  value: number;
  currency: string;
  transactionId: string;
};

function asText(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return '';
}

/**
 * `AW-` followed by the account digits. A lowercase `aw-` prefix is normalized.
 * Empty means the tag is off.
 */
export function parseGoogleAdsId(raw: unknown): string | null {
  const text = asText(raw);
  if (!text) return null;
  const normalized = text.replace(/^aw-/i, 'AW-');
  return ADS_ID_PATTERN.test(normalized) ? normalized : null;
}

/**
 * The conversion label is the part after the slash in `send_to`. It is
 * case-sensitive, so only surrounding whitespace is removed.
 */
export function parseGoogleAdsConversionLabel(raw: unknown): string | null {
  const text = asText(raw);
  if (!text || !CONVERSION_LABEL_PATTERN.test(text)) return null;
  // An Ads, Analytics, or Tag Manager id is not a conversion label.
  if (/^(AW-|GTM-|G-)/i.test(text)) return null;
  return text;
}

export function googleAdsIdSaveError(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    return 'Enter a Google Ads ID such as AW-12345678901.';
  }
  const text = raw.trim();
  if (!text) return null;
  if (text.includes('/')) {
    return 'Paste the Ads ID on its own, for example AW-12345678901. The part after the slash belongs in Conversion label.';
  }
  if (/^(GTM-|G-)/i.test(text)) {
    return 'Paste a Google Ads ID that starts with AW-.';
  }
  if (!parseGoogleAdsId(text)) {
    return 'Enter a Google Ads ID such as AW-12345678901.';
  }
  return null;
}

export function googleAdsLabelSaveError(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    return 'Enter the conversion label from the Ads snippet, for example 1V3KCKysjckdENXI6p5F.';
  }
  const text = raw.trim();
  if (!text) return null;
  if (
    text.includes('/') ||
    /^(AW-|GTM-|G-)/i.test(text)
  ) {
    return 'Paste only the conversion label, the part after the slash in the Ads snippet.';
  }
  if (!parseGoogleAdsConversionLabel(text)) {
    return 'Enter the conversion label from the Ads snippet, for example 1V3KCKysjckdENXI6p5F.';
  }
  return null;
}

/** Missing or blank counts as a placed order. A failed, canceled, or refunded status does not. */
export function isCountedPaymentStatus(code: unknown): boolean {
  if (code === undefined || code === null) return true;
  if (typeof code !== 'string') return false;
  const normalized = code.trim().toLowerCase();
  if (!normalized) return true;
  if (UNCOUNTED_PAYMENT.has(normalized)) return false;
  const tail = normalized.includes('_')
    ? normalized.slice(normalized.lastIndexOf('_') + 1)
    : normalized;
  return !UNCOUNTED_PAYMENT.has(tail);
}

/**
 * Major currency units from the order total. `0` is a real free order.
 * Anything missing, negative, or non-numeric is refused so the tag never
 * invents a value.
 */
export function parseConversionValue(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return null;
  const rounded = Math.round(raw * 10000) / 10000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function parseConversionCurrency(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().toUpperCase();
  return CURRENCY_PATTERN.test(text) ? text : null;
}

export function parseTransactionId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().toLowerCase();
  return TRANSACTION_ID_PATTERN.test(text) ? text : null;
}

/**
 * The confirmation-page payload. Returns null unless every field is present
 * and the payment status is one that should count.
 */
export function buildGoogleAdsConversion(input: {
  adsId: unknown;
  label: unknown;
  value: unknown;
  currency: unknown;
  transactionId: unknown;
  paymentStatusCode?: unknown;
}): GoogleAdsConversionEvent | null {
  if (!isCountedPaymentStatus(input.paymentStatusCode)) return null;
  const adsId = parseGoogleAdsId(input.adsId);
  const label = parseGoogleAdsConversionLabel(input.label);
  const value = parseConversionValue(input.value);
  const currency = parseConversionCurrency(input.currency);
  const transactionId = parseTransactionId(input.transactionId);
  if (!adsId || !label || value === null || !currency || !transactionId) {
    return null;
  }
  return {
    adsId,
    sendTo: `${adsId}/${label}`,
    value,
    currency,
    transactionId
  };
}

/** Google's gtag bootstrap for one Ads id. Null when the id is not safe to embed. */
export function googleAdsBootstrapScript(adsId: string): string | null {
  const id = parseGoogleAdsId(adsId);
  if (!id) return null;
  return (
    `window.dataLayer=window.dataLayer||[];` +
    `function gtag(){dataLayer.push(arguments);}` +
    `gtag('js',new Date());` +
    `gtag('config','${id}');`
  );
}
