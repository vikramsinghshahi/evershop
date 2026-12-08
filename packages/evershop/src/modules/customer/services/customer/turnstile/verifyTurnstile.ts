import { INVALID_PAYLOAD, SERVICE_UNAVAILABLE } from '../../../../../lib/util/httpStatus.js';
import {
  readTurnstileHostname,
  readTurnstileSecret,
  TURNSTILE_ACTION,
  TURNSTILE_FAILED,
  TURNSTILE_SITEVERIFY_URL,
  TURNSTILE_TIMEOUT_MS,
  TURNSTILE_TOKEN_MAX_LENGTH,
  TURNSTILE_UNAVAILABLE
} from './turnstileConfig.js';

export class TurnstileVerificationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'TurnstileVerificationError';
    this.statusCode = statusCode;
  }
}

export interface TurnstileFetchInit {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
}

export type TurnstileFetch = (
  url: string,
  init: TurnstileFetchInit
) => Promise<{
  ok: boolean;
  json: () => Promise<unknown>;
}>;

interface SiteverifyPayload {
  success?: unknown;
  hostname?: unknown;
  action?: unknown;
}

function failed(statusCode: number): TurnstileVerificationError {
  const message =
    statusCode === SERVICE_UNAVAILABLE ? TURNSTILE_UNAVAILABLE : TURNSTILE_FAILED;
  return new TurnstileVerificationError(message, statusCode);
}

function readPayload(value: unknown): SiteverifyPayload {
  if (!value || typeof value !== 'object') return {};
  return value as SiteverifyPayload;
}

/**
 * Confirms a Turnstile token with Cloudflare. Rejects before the password
 * check. A missing secret fails closed and does not call siteverify.
 */
export async function verifyTurnstileToken(
  token: unknown,
  remoteIp?: string,
  fetchImpl: TurnstileFetch = fetch
): Promise<void> {
  const secret = readTurnstileSecret();
  if (!secret) {
    throw new TurnstileVerificationError(TURNSTILE_UNAVAILABLE, SERVICE_UNAVAILABLE);
  }
  if (typeof token !== 'string') {
    throw failed(INVALID_PAYLOAD);
  }
  const responseToken = token.trim();
  if (!responseToken || responseToken.length > TURNSTILE_TOKEN_MAX_LENGTH) {
    throw failed(INVALID_PAYLOAD);
  }

  const body = new URLSearchParams();
  body.set('secret', secret);
  body.set('response', responseToken);
  const ip = typeof remoteIp === 'string' ? remoteIp.trim() : '';
  if (ip) body.set('remoteip', ip);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS);
  let result: { ok: boolean; json: () => Promise<unknown> };
  try {
    result = await fetchImpl(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal
    });
  } catch {
    throw failed(SERVICE_UNAVAILABLE);
  } finally {
    clearTimeout(timer);
  }

  if (!result.ok) {
    throw failed(SERVICE_UNAVAILABLE);
  }

  let payload: SiteverifyPayload;
  try {
    payload = readPayload(await result.json());
  } catch {
    throw failed(SERVICE_UNAVAILABLE);
  }

  if (payload.success !== true) {
    throw failed(INVALID_PAYLOAD);
  }

  const expectedHost = readTurnstileHostname();
  if (expectedHost) {
    const hostname = typeof payload.hostname === 'string' ? payload.hostname : '';
    if (hostname.toLowerCase() !== expectedHost.toLowerCase()) {
      throw failed(INVALID_PAYLOAD);
    }
  }

  if (
    typeof payload.action === 'string' &&
    payload.action !== '' &&
    payload.action !== TURNSTILE_ACTION
  ) {
    throw failed(INVALID_PAYLOAD);
  }
}
