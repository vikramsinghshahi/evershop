import { isZeroDecimalCurrency } from './paypalPayload.js';

const DECIMAL = /^\d+(\.\d+)?$/;
const CURRENCY = /^[A-Za-z]{3}$/;

export class PaypalPaymentMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaypalPaymentMismatchError';
  }
}

export type PaypalPaymentMatchResult =
  | { ok: true; currency: string; value: string }
  | { ok: false; reason: string };

/**
 * A PayPal capture or authorization may settle the shop order only when its
 * amount and currency are the order total. Missing money data is a mismatch:
 * the order total is never substituted for a blank PayPal amount.
 */
export function matchPaypalPayment(
  order: { grand_total?: unknown; currency?: unknown } | null | undefined,
  payment: {
    amount?: { value?: unknown; currency_code?: unknown } | null;
  } | null | undefined
): PaypalPaymentMatchResult {
  const orderCurrency = normalizeCurrency(order?.currency);
  const paidCurrency = normalizeCurrency(payment?.amount?.currency_code);
  if (!orderCurrency) {
    return { ok: false, reason: 'The order has no currency.' };
  }
  if (!paidCurrency) {
    return { ok: false, reason: 'PayPal did not send a currency.' };
  }
  if (paidCurrency !== orderCurrency) {
    return {
      ok: false,
      reason: `PayPal reported ${paidCurrency} and the order is ${orderCurrency}.`
    };
  }
  const paid = toMinor(payment?.amount?.value, paidCurrency);
  const due = toMinor(order?.grand_total, orderCurrency);
  if (paid === null) {
    return { ok: false, reason: 'PayPal did not send a usable amount.' };
  }
  if (due === null) {
    return { ok: false, reason: 'The order total is not a usable amount.' };
  }
  if (paid !== due) {
    return {
      ok: false,
      reason: `PayPal reported ${formatMinor(paid, paidCurrency)} ${paidCurrency} and the order total is ${formatMinor(due, orderCurrency)} ${orderCurrency}.`
    };
  }
  return {
    ok: true,
    currency: paidCurrency,
    value: formatMinor(paid, paidCurrency)
  };
}

function normalizeCurrency(raw: unknown): string {
  if (typeof raw !== 'string' || !CURRENCY.test(raw.trim())) {
    return '';
  }
  return raw.trim().toUpperCase();
}

/**
 * Integer minor units, using the same scale PayPal create uses. Extra
 * fractional digits that are not zero are rejected so a value cannot be
 * rounded into the order total.
 */
function toMinor(raw: unknown, currency: string): number | null {
  const text =
    typeof raw === 'number'
      ? Number.isFinite(raw)
        ? String(raw)
        : ''
      : typeof raw === 'string'
        ? raw.trim()
        : '';
  if (!DECIMAL.test(text)) {
    return null;
  }
  const digits = isZeroDecimalCurrency(currency) ? 0 : 2;
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > digits && /[1-9]/.test(fraction.slice(digits))) {
    return null;
  }
  const scale = 10 ** digits;
  const minor =
    Number(whole) * scale + Number((fraction + '00').slice(0, digits) || '0');
  if (!Number.isSafeInteger(minor) || minor < 0) {
    return null;
  }
  return minor;
}

function formatMinor(minor: number, currency: string): string {
  if (isZeroDecimalCurrency(currency)) {
    return String(minor);
  }
  return (minor / 100).toFixed(2);
}
