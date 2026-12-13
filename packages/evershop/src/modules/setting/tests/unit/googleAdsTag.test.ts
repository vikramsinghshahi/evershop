import { describe, expect, it } from '@jest/globals';
import branding from '../../graphql/types/BrandingSetting/BrandingSetting.resolvers.js';
import {
  buildGoogleAdsConversion,
  googleAdsBootstrapScript,
  googleAdsIdSaveError,
  googleAdsLabelSaveError,
  parseGoogleAdsConversionLabel,
  parseGoogleAdsId
} from '../../services/googleAdsTag.js';

const ORDER_ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

describe('parseGoogleAdsId', () => {
  it('accepts an Ads id and normalizes a lowercase prefix', () => {
    expect(parseGoogleAdsId('AW-18586707029')).toBe('AW-18586707029');
    expect(parseGoogleAdsId('  aw-18586707029  ')).toBe('AW-18586707029');
  });

  it('treats a missing id as off', () => {
    expect(parseGoogleAdsId(undefined)).toBeNull();
    expect(parseGoogleAdsId(null)).toBeNull();
    expect(parseGoogleAdsId('')).toBeNull();
    expect(parseGoogleAdsId('   ')).toBeNull();
  });

  it('rejects Analytics ids, Tag Manager ids, and the combined send_to value', () => {
    expect(parseGoogleAdsId('G-ABC123')).toBeNull();
    expect(parseGoogleAdsId('GTM-KXJDGW5P')).toBeNull();
    expect(parseGoogleAdsId('AW-18586707029/1V3KCKysjckdENXI6p5F')).toBeNull();
    expect(parseGoogleAdsId("AW-1');alert(1)")).toBeNull();
    expect(parseGoogleAdsId('AW-12')).toBeNull();
  });
});

describe('parseGoogleAdsConversionLabel', () => {
  it('keeps the label case-sensitive', () => {
    expect(parseGoogleAdsConversionLabel('1V3KCKysjckdENXI6p5F')).toBe(
      '1V3KCKysjckdENXI6p5F'
    );
    expect(parseGoogleAdsConversionLabel('  1V3KCKysjckdENXI6p5F  ')).toBe(
      '1V3KCKysjckdENXI6p5F'
    );
  });

  it('rejects a full send_to value, an Ads id, and script text', () => {
    expect(
      parseGoogleAdsConversionLabel('AW-18586707029/1V3KCKysjckdENXI6p5F')
    ).toBeNull();
    expect(parseGoogleAdsConversionLabel('AW-18586707029')).toBeNull();
    expect(parseGoogleAdsConversionLabel("');alert(1)//")).toBeNull();
    expect(parseGoogleAdsConversionLabel('')).toBeNull();
  });
});

describe('admin save messages', () => {
  it('allows an empty field and rejects a non-text value', () => {
    expect(googleAdsIdSaveError('')).toBeNull();
    expect(googleAdsIdSaveError('   ')).toBeNull();
    expect(googleAdsLabelSaveError(null)).toBeNull();
    expect(googleAdsIdSaveError({ id: 'AW-18586707029' })).toMatch(/AW-/);
    expect(googleAdsLabelSaveError(['1V3KCKysjckdENXI6p5F'])).toMatch(
      /conversion label/
    );
  });

  it('tells the admin to split a pasted send_to value', () => {
    expect(googleAdsIdSaveError('AW-18586707029/1V3KCKysjckdENXI6p5F')).toMatch(
      /Conversion label/
    );
    expect(googleAdsLabelSaveError('AW-18586707029/1V3KCKysjckdENXI6p5F')).toMatch(
      /conversion label/
    );
  });

  it('rejects an Analytics or Tag Manager id in the Ads field', () => {
    expect(googleAdsIdSaveError('G-XXXXXXXXXX')).toMatch(/AW-/);
    expect(googleAdsIdSaveError('GTM-KXJDGW5P')).toMatch(/AW-/);
  });
});

describe('buildGoogleAdsConversion', () => {
  const base = {
    adsId: 'AW-18586707029',
    label: '1V3KCKysjckdENXI6p5F',
    value: 249.5,
    currency: 'inr',
    transactionId: ORDER_ID,
    paymentStatusCode: 'paypal_captured'
  };

  it('builds send_to from the id and label and uses the order total', () => {
    expect(buildGoogleAdsConversion(base)).toEqual({
      adsId: 'AW-18586707029',
      sendTo: 'AW-18586707029/1V3KCKysjckdENXI6p5F',
      value: 249.5,
      currency: 'INR',
      transactionId: ORDER_ID
    });
  });

  it('sends a free order as zero and refuses a missing or negative total', () => {
    expect(buildGoogleAdsConversion({ ...base, value: 0 })?.value).toBe(0);
    expect(buildGoogleAdsConversion({ ...base, value: undefined })).toBeNull();
    expect(buildGoogleAdsConversion({ ...base, value: -1 })).toBeNull();
    expect(buildGoogleAdsConversion({ ...base, value: Number.NaN })).toBeNull();
    expect(
      buildGoogleAdsConversion({ ...base, value: '249.50' as unknown as number })
    ).toBeNull();
  });

  it('stays off when the id or the label is missing', () => {
    expect(buildGoogleAdsConversion({ ...base, adsId: '' })).toBeNull();
    expect(buildGoogleAdsConversion({ ...base, label: '' })).toBeNull();
    expect(buildGoogleAdsConversion({ ...base, currency: '' })).toBeNull();
    expect(buildGoogleAdsConversion({ ...base, transactionId: '10024' })).toBeNull();
  });

  it('skips a failed, canceled, or refunded payment and counts a pending order', () => {
    expect(
      buildGoogleAdsConversion({ ...base, paymentStatusCode: 'paypal_failed' })
    ).toBeNull();
    expect(
      buildGoogleAdsConversion({ ...base, paymentStatusCode: 'canceled' })
    ).toBeNull();
    expect(
      buildGoogleAdsConversion({ ...base, paymentStatusCode: 'refunded' })
    ).toBeNull();
    expect(
      buildGoogleAdsConversion({ ...base, paymentStatusCode: 'pending' })?.sendTo
    ).toBe('AW-18586707029/1V3KCKysjckdENXI6p5F');
    expect(
      buildGoogleAdsConversion({ ...base, paymentStatusCode: undefined })?.value
    ).toBe(249.5);
  });
});

describe('googleAdsBootstrapScript', () => {
  it('embeds only a validated Ads id', () => {
    const script = googleAdsBootstrapScript('aw-18586707029');
    expect(script).toContain("gtag('config','AW-18586707029')");
    expect(googleAdsBootstrapScript("AW-1');alert(1)")).toBeNull();
    expect(googleAdsBootstrapScript('G-ABC123')).toBeNull();
  });
});

describe('Setting Google Ads resolvers', () => {
  const setting = branding.Setting;

  it('returns a normalized id and drops an invalid stored value', () => {
    expect(
      setting.googleAdsId([{ name: 'googleAdsId', value: ' aw-18586707029 ' }])
    ).toBe('AW-18586707029');
    expect(
      setting.googleAdsId([
        { name: 'googleAdsId', value: 'AW-18586707029/1V3KCKysjckdENXI6p5F' }
      ])
    ).toBeNull();
    expect(setting.googleAdsId([])).toBeNull();
  });

  it('returns the label only when it is safe to embed', () => {
    expect(
      setting.googleAdsConversionLabel([
        { name: 'googleAdsConversionLabel', value: '1V3KCKysjckdENXI6p5F' }
      ])
    ).toBe('1V3KCKysjckdENXI6p5F');
    expect(
      setting.googleAdsConversionLabel([
        { name: 'googleAdsConversionLabel', value: '<script>' }
      ])
    ).toBeNull();
  });
});
