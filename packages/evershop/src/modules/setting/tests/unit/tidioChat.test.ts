import { describe, expect, it } from '@jest/globals';
import {
  parseTidioPublicKey,
  tidioPublicKeySaveError,
  tidioScriptSrc
} from '../../services/tidioChat.js';

const KEY = 'lxge8erzltppjlnq2pragaip2sfqax30';

describe('parseTidioPublicKey', () => {
  it('accepts the public key and a pasted Tidio snippet', () => {
    expect(parseTidioPublicKey(KEY)).toBe(KEY);
    expect(
      parseTidioPublicKey(
        `<script src="//code.tidio.co/${KEY}.js" async></script>`
      )
    ).toBe(KEY);
    expect(parseTidioPublicKey(`https://code.tidio.co/${KEY}.js`)).toBe(KEY);
  });

  it('treats a missing key as off', () => {
    expect(parseTidioPublicKey(undefined)).toBeNull();
    expect(parseTidioPublicKey(null)).toBeNull();
    expect(parseTidioPublicKey('')).toBeNull();
    expect(parseTidioPublicKey('   ')).toBeNull();
  });

  it('rejects another host and a short token', () => {
    expect(parseTidioPublicKey('https://evil.test/tidio.js')).toBeNull();
    expect(parseTidioPublicKey('not-a-key')).toBeNull();
    expect(parseTidioPublicKey('<script>alert(1)</script>')).toBeNull();
  });
});

describe('tidioScriptSrc', () => {
  it('builds the Tidio script address and nothing else', () => {
    expect(tidioScriptSrc(KEY)).toBe(`https://code.tidio.co/${KEY}.js`);
    expect(tidioScriptSrc('')).toBeNull();
    expect(tidioScriptSrc('https://evil.test/a.js')).toBeNull();
  });
});

describe('tidioPublicKeySaveError', () => {
  it('allows empty and rejects a value that is not a Tidio key', () => {
    expect(tidioPublicKeySaveError('')).toBeNull();
    expect(tidioPublicKeySaveError(null)).toBeNull();
    expect(tidioPublicKeySaveError('https://evil.test/a.js')).toMatch(/Tidio/);
    expect(tidioPublicKeySaveError({ key: KEY })).toMatch(/Tidio/);
  });
});
