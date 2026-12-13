import { describe, expect, it } from '@jest/globals';
import {
  parseStoreWhatsapp,
  storeWhatsappHref,
  storeWhatsappSaveError
} from '../../services/storeWhatsapp.js';

describe('parseStoreWhatsapp', () => {
  it('keeps a country-code number and strips spacing', () => {
    expect(parseStoreWhatsapp('919876543210')).toBe('919876543210');
    expect(parseStoreWhatsapp(' +91 98765 43210 ')).toBe('919876543210');
  });

  it('reads the number from a wa.me link and ignores a different site', () => {
    expect(parseStoreWhatsapp('https://wa.me/919876543210')).toBe(
      '919876543210'
    );
    expect(
      parseStoreWhatsapp('https://api.whatsapp.com/send?phone=919876543210')
    ).toBe('919876543210');
    expect(parseStoreWhatsapp('https://example.com/919876543210')).toBeNull();
  });

  it('treats a missing number as off', () => {
    expect(parseStoreWhatsapp(undefined)).toBeNull();
    expect(parseStoreWhatsapp(null)).toBeNull();
    expect(parseStoreWhatsapp('')).toBeNull();
    expect(parseStoreWhatsapp('   ')).toBeNull();
  });

  it('rejects a local trunk prefix, a short number, and text', () => {
    expect(parseStoreWhatsapp('09876543210')).toBeNull();
    expect(parseStoreWhatsapp('12345')).toBeNull();
    expect(parseStoreWhatsapp('call me')).toBeNull();
    expect(parseStoreWhatsapp('919876543210123456')).toBeNull();
  });
});

describe('storeWhatsappHref', () => {
  it('builds the wa.me address and nothing else', () => {
    expect(storeWhatsappHref('919876543210')).toBe('https://wa.me/919876543210');
    expect(storeWhatsappHref('')).toBeNull();
    expect(storeWhatsappHref('https://evil.test')).toBeNull();
  });
});

describe('storeWhatsappSaveError', () => {
  it('allows empty and rejects a number that cannot open a chat', () => {
    expect(storeWhatsappSaveError('')).toBeNull();
    expect(storeWhatsappSaveError(null)).toBeNull();
    expect(storeWhatsappSaveError('12345')).toMatch(/919876543210/);
    expect(storeWhatsappSaveError({ phone: '919876543210' })).toMatch(
      /919876543210/
    );
  });
});
