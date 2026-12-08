import { describe, expect, it, beforeEach, afterEach } from '@jest/globals';
import {
  TURNSTILE_FAILED,
  TURNSTILE_SITEVERIFY_URL,
  TURNSTILE_UNAVAILABLE
} from '../../services/customer/turnstile/turnstileConfig.js';
import {
  TurnstileVerificationError,
  verifyTurnstileToken,
  type TurnstileFetch
} from '../../services/customer/turnstile/verifyTurnstile.js';
import { guardTurnstile } from '../../services/customer/turnstile/guardTurnstile.js';

const SECRET = 'test-secret';
const TOKEN = 'token-from-widget';

function jsonResult(body: unknown, ok = true) {
  return {
    ok,
    json: async () => body
  };
}

function callsOf(impl: TurnstileFetch & { calls: Array<{ url: string; body: string }> }) {
  return impl.calls;
}

function recordingFetch(
  result: { ok: boolean; json: () => Promise<unknown> } | Error
): TurnstileFetch & { calls: Array<{ url: string; body: string }> } {
  const calls: Array<{ url: string; body: string }> = [];
  const impl = async (url: string, init: { body: string }) => {
    calls.push({ url, body: init.body });
    if (result instanceof Error) throw result;
    return result;
  };
  return Object.assign(impl, { calls });
}

describe('verifyTurnstileToken', () => {
  const previous = {
    secret: process.env.TURNSTILE_SECRET_KEY,
    host: process.env.TURNSTILE_HOSTNAME
  };

  beforeEach(() => {
    process.env.TURNSTILE_SECRET_KEY = SECRET;
    delete process.env.TURNSTILE_HOSTNAME;
  });

  afterEach(() => {
    if (previous.secret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previous.secret;
    if (previous.host === undefined) delete process.env.TURNSTILE_HOSTNAME;
    else process.env.TURNSTILE_HOSTNAME = previous.host;
  });

  it('fails closed when the secret is missing and does not call siteverify', async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const fetchImpl = recordingFetch(jsonResult({ success: true }));
    await expect(verifyTurnstileToken(TOKEN, '127.0.0.1', fetchImpl)).rejects.toMatchObject({
      message: TURNSTILE_UNAVAILABLE,
      statusCode: 503
    });
    expect(callsOf(fetchImpl)).toEqual([]);
  });

  it.each([undefined, null, '', '   ', 12, { token: TOKEN }])(
    'rejects a missing or blank token (%p) before siteverify',
    async (token) => {
      const fetchImpl = recordingFetch(jsonResult({ success: true }));
      await expect(verifyTurnstileToken(token, undefined, fetchImpl)).rejects.toMatchObject({
        message: TURNSTILE_FAILED,
        statusCode: 400
      });
      expect(callsOf(fetchImpl)).toEqual([]);
    }
  );

  it('rejects a token longer than 2048 characters before siteverify', async () => {
    const fetchImpl = recordingFetch(jsonResult({ success: true }));
    await expect(
      verifyTurnstileToken('a'.repeat(2049), '127.0.0.1', fetchImpl)
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(callsOf(fetchImpl)).toEqual([]);
  });

  it('posts the secret, token, and ip, and accepts success', async () => {
    const fetchImpl = recordingFetch(
      jsonResult({ success: true, hostname: 'shop.example', action: 'login' })
    );
    await verifyTurnstileToken(`  ${TOKEN}  `, '203.0.113.5', fetchImpl);
    const [call] = callsOf(fetchImpl);
    expect(call.url).toBe(TURNSTILE_SITEVERIFY_URL);
    const params = new URLSearchParams(call.body);
    expect(params.get('secret')).toBe(SECRET);
    expect(params.get('response')).toBe(TOKEN);
    expect(params.get('remoteip')).toBe('203.0.113.5');
  });

  it('omits a blank ip', async () => {
    const fetchImpl = recordingFetch(jsonResult({ success: true }));
    await verifyTurnstileToken(TOKEN, '   ', fetchImpl);
    const params = new URLSearchParams(callsOf(fetchImpl)[0].body);
    expect(params.get('remoteip')).toBeNull();
  });

  it('rejects success that is not boolean true', async () => {
    const fetchImpl = recordingFetch(jsonResult({ success: 'true' }));
    await expect(verifyTurnstileToken(TOKEN, undefined, fetchImpl)).rejects.toMatchObject({
      message: TURNSTILE_FAILED,
      statusCode: 400
    });
  });

  it('rejects a reused or failed token without echoing siteverify details', async () => {
    const fetchImpl = recordingFetch(
      jsonResult({ success: false, 'error-codes': ['timeout-or-duplicate'] })
    );
    try {
      await verifyTurnstileToken(TOKEN, undefined, fetchImpl);
      throw new Error('expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(TurnstileVerificationError);
      expect((error as Error).message).toBe(TURNSTILE_FAILED);
      expect((error as Error).message).not.toContain('timeout-or-duplicate');
      expect((error as Error).message).not.toContain(SECRET);
      expect((error as Error).message).not.toContain(TOKEN);
    }
  });

  it('fails closed when siteverify is unreachable or not ok', async () => {
    await expect(
      verifyTurnstileToken(TOKEN, undefined, recordingFetch(new Error('down')))
    ).rejects.toMatchObject({ statusCode: 503 });
    await expect(
      verifyTurnstileToken(TOKEN, undefined, recordingFetch(jsonResult({}, false)))
    ).rejects.toMatchObject({ statusCode: 503 });
    await expect(
      verifyTurnstileToken(
        TOKEN,
        undefined,
        recordingFetch({
          ok: true,
          json: async () => {
            throw new Error('bad json');
          }
        })
      )
    ).rejects.toMatchObject({ statusCode: 503 });
  });

  it('locks the hostname only when TURNSTILE_HOSTNAME is set', async () => {
    process.env.TURNSTILE_HOSTNAME = 'Shop.Example';
    await verifyTurnstileToken(
      TOKEN,
      undefined,
      recordingFetch(jsonResult({ success: true, hostname: 'shop.example' }))
    );
    await expect(
      verifyTurnstileToken(
        TOKEN,
        undefined,
        recordingFetch(jsonResult({ success: true, hostname: 'evil.example' }))
      )
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      verifyTurnstileToken(
        TOKEN,
        undefined,
        recordingFetch(jsonResult({ success: true }))
      )
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejects a token minted for a different action', async () => {
    await expect(
      verifyTurnstileToken(
        TOKEN,
        undefined,
        recordingFetch(jsonResult({ success: true, action: 'register' }))
      )
    ).rejects.toMatchObject({ statusCode: 400 });
    await verifyTurnstileToken(
      TOKEN,
      undefined,
      recordingFetch(jsonResult({ success: true }))
    );
  });
});

describe('guardTurnstile', () => {
  const previous = process.env.TURNSTILE_SECRET_KEY;

  afterEach(() => {
    if (previous === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = previous;
  });

  function capture() {
    const state: { status?: number; body?: unknown } = {};
    const response = {
      status(code: number) {
        state.status = code;
        return response;
      },
      json(body: unknown) {
        state.body = body;
        return response;
      }
    };
    return { state, response };
  }

  it('returns 503 and does not continue when the secret is missing', async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const { state, response } = capture();
    const allowed = await guardTurnstile(
      { body: { turnstileToken: TOKEN }, ip: '127.0.0.1' } as never,
      response as never
    );
    expect(allowed).toBe(false);
    expect(state.status).toBe(503);
    expect(state.body).toEqual({
      error: { status: 503, message: TURNSTILE_UNAVAILABLE }
    });
  });

  it('returns 400 for an empty token and does not check the password', async () => {
    process.env.TURNSTILE_SECRET_KEY = SECRET;
    const { state, response } = capture();
    const allowed = await guardTurnstile(
      { body: { email: 'a@b.c', password: 'secret', turnstileToken: '' }, ip: '' } as never,
      response as never
    );
    expect(allowed).toBe(false);
    expect(state).toEqual({
      status: 400,
      body: { error: { status: 400, message: TURNSTILE_FAILED } }
    });
  });
});
