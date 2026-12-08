/**
 * Public site key and server secret for Cloudflare Turnstile.
 * The site key is safe to render. The secret stays in this module.
 */

export const TURNSTILE_TOKEN_FIELD = 'turnstileToken';
export const TURNSTILE_ACTION = 'login';
export const TURNSTILE_SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_TIMEOUT_MS = 5_000;
export const TURNSTILE_TOKEN_MAX_LENGTH = 2048;

export const TURNSTILE_UNAVAILABLE = 'Human verification is unavailable.';
export const TURNSTILE_FAILED = 'Verification failed. Try again.';

function trimmed(name: string): string {
  const value = process.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

/** Public site key. Empty when the widget must stay disabled. */
export function readTurnstileSiteKey(): string {
  return trimmed('TURNSTILE_SITE_KEY');
}

/** Server secret. Empty when verification must fail closed. */
export function readTurnstileSecret(): string {
  return trimmed('TURNSTILE_SECRET_KEY');
}

/**
 * Optional hostname lock. Unset skips the check so local dummy keys work.
 * When set, siteverify must report this hostname.
 */
export function readTurnstileHostname(): string {
  return trimmed('TURNSTILE_HOSTNAME');
}
