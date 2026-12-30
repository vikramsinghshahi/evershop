import {
  INK,
  LINE,
  MUTED,
  SOFT
} from '../../../../lib/mail/templates/tokens.js';

/**
 * Emails that tell the store owner something needs attention. Each key is
 * also its switch under `system.notification_emails.<key>.enabled` in the app
 * config. Every alert is on unless that switch is `false`.
 */
export const STORE_ALERTS = [
  'store_new_customer',
  'store_new_order',
  'store_payment_failed',
  'store_designer_applied',
  'store_design_submitted',
  'store_payout_changed'
] as const;

export type StoreAlertKey = (typeof STORE_ALERTS)[number];

export interface StoreAlertField {
  label: string;
  value: string;
}

export interface StoreAlertItem {
  name: string;
  details: string[];
  amount: string;
}

export interface StoreAlert {
  subject: string;
  heading: string;
  intro: string;
  fields: StoreAlertField[];
  items?: StoreAlertItem[];
  totals?: StoreAlertField[];
  /** Free-text blocks such as an address or a customer note. */
  blocks?: { label: string; lines: string[] }[];
  /** Admin path starting with `/admin`. */
  action: { path: string; label: string };
  replyTo?: string | null;
  replyName?: string;
}

export interface StoreAlertContext {
  locale: string;
  timeZone: string;
}

export type StoreAlertEmail = {
  to: string;
  subject: string;
  template: string;
  data: Record<string, unknown>;
  locale: string;
  replyTo?: string;
};

export interface StoreAlertDeps {
  readConfig: (key: StoreAlertKey) => unknown;
  getStoreEmail: () => Promise<unknown>;
  getContext: () => Promise<StoreAlertContext>;
  getBaseUrl: () => string;
  send: (key: StoreAlertKey, email: StoreAlertEmail) => Promise<void>;
  warn: (message: string) => void;
  logError: (message: string) => void;
}

export type StoreAlertResult = 'sent' | 'disabled' | 'skipped' | 'failed';

export const STORE_ALERT_TEMPLATE = `{{#> emailLayout preheader=intro}}
<h1 style="margin:0 0 8px;font-size:22px;line-height:1.3;font-weight:700;color:${INK};">{{heading}}</h1>
<p style="margin:0 0 18px;">{{intro}}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
{{#each fields}}<tr><td style="padding:6px 12px 6px 0;width:38%;font-size:14px;line-height:1.45;color:${MUTED};vertical-align:top;">{{this.label}}</td><td style="padding:6px 0;font-size:14px;line-height:1.45;color:${INK};vertical-align:top;word-break:break-word;">{{this.value}}</td></tr>{{/each}}
</table>
{{#if items.length}}
<p style="margin:22px 0 4px;font-size:14px;font-weight:600;color:${INK};">Items</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
{{#each items}}<tr><td style="padding:12px 12px 12px 0;border-bottom:1px solid ${LINE};font-size:14px;line-height:1.45;color:${INK};vertical-align:top;word-break:break-word;"><strong>{{this.name}}</strong>{{#each this.details}}<br><span style="font-size:13px;color:${MUTED};">{{this}}</span>{{/each}}</td><td style="padding:12px 0;border-bottom:1px solid ${LINE};font-size:14px;line-height:1.45;color:${INK};text-align:right;white-space:nowrap;vertical-align:top;">{{this.amount}}</td></tr>{{/each}}
</table>
{{/if}}
{{#if totals.length}}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 0;">
{{#each totals}}<tr><td style="padding:4px 0;font-size:14px;color:${MUTED};{{#if @last}}font-weight:700;color:${INK};{{/if}}">{{this.label}}</td><td style="padding:4px 0;font-size:14px;text-align:right;color:${INK};{{#if @last}}font-weight:700;{{/if}}">{{this.value}}</td></tr>{{/each}}
</table>
{{/if}}
{{#each blocks}}<p style="margin:22px 0 6px;font-size:14px;font-weight:600;color:${INK};">{{this.label}}</p><div style="padding:12px 14px;background:${SOFT};border-radius:6px;font-size:14px;line-height:1.55;color:${INK};word-break:break-word;">{{#each this.lines}}{{#unless @first}}<br>{{/unless}}{{this}}{{/each}}</div>{{/each}}
<div style="margin:24px 0 0;">{{> button href=actionUrl label=actionLabel}}</div>
{{#if replyName}}<p style="margin:18px 0 0;font-size:13px;color:${MUTED};">Reply to this email to write to {{replyName}}.</p>{{/if}}
{{/emailLayout}}`;

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return typeof value === 'string' ? value.trim() : '';
}

/** One line, safe for a subject header. */
export function oneLine(value: unknown, max = 150): string {
  const flat = text(value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export function lines(value: unknown, max = 2000): string[] {
  const body = text(value);
  const clipped = body.length > max ? `${body.slice(0, max)}…` : body;
  return clipped
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function fields(pairs: [string, unknown][]): StoreAlertField[] {
  return pairs
    .map(([label, value]) => ({ label, value: text(value) }))
    .filter((field) => field.value !== '');
}

export function blocks(
  pairs: [string, unknown][]
): { label: string; lines: string[] }[] {
  return pairs
    .map(([label, value]) => ({
      label,
      lines: Array.isArray(value)
        ? value.map(text).filter(Boolean)
        : lines(value)
    }))
    .filter((block) => block.lines.length > 0);
}

/** A positive whole-number id from an event payload, or null. */
export function eventId(value: unknown): number | null {
  const id =
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof id === 'number' &&
    Number.isInteger(id) &&
    id > 0 &&
    id <= 2147483647
    ? id
    : null;
}

function safeLocale(locale: string): string {
  try {
    return locale ? Intl.getCanonicalLocales(locale)[0] ?? 'en' : 'en';
  } catch {
    return 'en';
  }
}

export function formatDateTime(
  value: unknown,
  context: StoreAlertContext
): string {
  if (!(value instanceof Date) && typeof value !== 'string') {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  };
  const locale = safeLocale(context.locale);
  try {
    return new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: context.timeZone || 'UTC'
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: 'UTC'
    }).format(date);
  }
}

export function formatMoney(
  value: unknown,
  currency: unknown,
  context: StoreAlertContext
): string {
  const amount = toAmount(value);
  const code = text(currency).toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) {
    try {
      return new Intl.NumberFormat(safeLocale(context.locale), {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }).format(amount);
    } catch {
      // Fall through to plain digits.
    }
  }
  return code ? `${amount.toFixed(2)} ${code}` : amount.toFixed(2);
}

export function toAmount(value: unknown): number {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
}

/** Only an explicit off value disables an alert. */
export function isStoreAlertEnabled(config: unknown): boolean {
  const value =
    config && typeof config === 'object'
      ? (config as { enabled?: unknown }).enabled
      : config;
  return !(
    value === false ||
    value === 0 ||
    value === 'false' ||
    value === '0'
  );
}

/**
 * Builds and sends one alert to the store email. Never throws, so a mail
 * problem stays inside this subscriber.
 */
export async function deliverStoreAlert(
  key: StoreAlertKey,
  build: (context: StoreAlertContext) => Promise<StoreAlert | null>,
  deps: StoreAlertDeps
): Promise<StoreAlertResult> {
  try {
    if (!isStoreAlertEnabled(deps.readConfig(key))) {
      return 'disabled';
    }
    const to = text(await deps.getStoreEmail());
    if (!to) {
      deps.warn(
        `Store alert "${key}" was not sent: the store email is not set in admin settings.`
      );
      return 'skipped';
    }
    const context = await deps.getContext();
    const alert = await build(context);
    if (!alert) {
      deps.warn(`Store alert "${key}" was not sent: nothing to report.`);
      return 'skipped';
    }
    const reply = text(alert.replyTo);
    const replyTo = EMAIL.test(reply) ? reply : '';
    await deps.send(key, {
      to,
      subject: oneLine(alert.subject) || alert.heading,
      template: STORE_ALERT_TEMPLATE,
      locale: context.locale,
      ...(replyTo ? { replyTo } : {}),
      data: {
        heading: alert.heading,
        intro: alert.intro,
        fields: alert.fields,
        items: alert.items ?? [],
        totals: alert.totals ?? [],
        blocks: alert.blocks ?? [],
        actionUrl: `${deps.getBaseUrl()}${alert.action.path}`,
        actionLabel: alert.action.label,
        replyName: replyTo ? oneLine(alert.replyName) || replyTo : ''
      }
    });
    return 'sent';
  } catch (failure) {
    try {
      const reason =
        failure instanceof Error ? failure.message : String(failure);
      deps.logError(`Store alert "${key}" failed: ${reason}`);
    } catch {
      // Logging must not break the subscriber either.
    }
    return 'failed';
  }
}
