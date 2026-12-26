import { describe, expect, it } from '@jest/globals';
import { previewImageUrl } from '../../previewImage.js';

const NEON =
  'https://br-raspy-leaf-aoex1sms.storage.c-2.ap-southeast-1.aws.neon.tech/bharattextileimages/catalog/4021/2090/soft-white-fabric-folds.png';

describe('previewImageUrl', () => {
  it('returns an empty string when the source is missing', () => {
    expect(previewImageUrl(undefined, 320)).toBe('');
    expect(previewImageUrl(null, 320)).toBe('');
    expect(previewImageUrl('   ', 320)).toBe('');
  });

  it('leaves a blob or data preview alone', () => {
    expect(previewImageUrl('blob:https://bharattextileindia.com/abc', 640)).toBe(
      'blob:https://bharattextileindia.com/abc'
    );
    expect(previewImageUrl('data:image/png;base64,aaa', 640)).toBe(
      'data:image/png;base64,aaa'
    );
  });

  it('does not wrap an address that is already an /images URL', () => {
    const already = '/images?src=public%2Fapply-fabric%2Fbag.webp&w=160&q=70';
    expect(previewImageUrl(already, 640)).toBe(already);
    const absolute =
      'https://bharattextileindia.com/images?src=public%2Fapply-fabric%2Fbag.webp&w=160&q=70';
    expect(previewImageUrl(absolute, 640)).toBe(absolute);
  });

  it('leaves a signed fabric upload URL alone', () => {
    const signed = '/api/fabric/design-file?name=abc.png&sig=xyz';
    expect(previewImageUrl(signed, 800)).toBe(signed);
    expect(previewImageUrl('/fabric/design-file?name=abc.png&sig=xyz', 800)).toBe(
      '/fabric/design-file?name=abc.png&sig=xyz'
    );
  });

  it('sends a Neon original through the image proxy', () => {
    expect(previewImageUrl(NEON, 768)).toBe(
      `/images?src=${encodeURIComponent(NEON)}&w=768&q=75`
    );
  });

  it('sends a local asset path through the image proxy', () => {
    expect(previewImageUrl('/assets/designer-designs/a.webp', 160, 70)).toBe(
      '/images?src=%2Fassets%2Fdesigner-designs%2Fa.webp&w=160&q=70'
    );
  });

  it('falls back when width or quality is outside the allowed range', () => {
    expect(previewImageUrl('/home/cotton.webp', 0)).toContain('w=800');
    expect(previewImageUrl('/home/cotton.webp', 20.5)).toContain('w=800');
    expect(previewImageUrl('/home/cotton.webp', 4000)).toContain('w=1600');
    expect(previewImageUrl('/home/cotton.webp', 320, 0)).toContain('q=75');
    expect(previewImageUrl('/home/cotton.webp', 320, 101)).toContain('q=75');
  });
});
