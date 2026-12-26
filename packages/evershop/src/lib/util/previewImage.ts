/**
 * Storefront preview URL. The database keeps the original file address.
 * The browser asks `/images` for a small copy so a Neon/S3 original is not
 * downloaded on every page view.
 *
 * Left unchanged:
 * - empty input
 * - blob: and data: previews from a file the shopper just picked
 * - an address that is already an `/images` URL
 * - `/fabric/design-file` and `/api/fabric/design-file`, which stream a
 *   signed upload and are not a path the image processor can open
 */
const MAX_PREVIEW_WIDTH = 1600;

export function previewImageUrl(
  src: string | null | undefined,
  width: number,
  quality = 75
): string {
  if (typeof src !== 'string') {
    return '';
  }
  const value = src.trim();
  if (!value) {
    return '';
  }
  if (/^(blob:|data:)/i.test(value)) {
    return value;
  }
  if (value.startsWith('/images?') || /\/images\?/.test(value)) {
    return value;
  }
  if (
    value.startsWith('/fabric/design-file') ||
    value.startsWith('/api/fabric/design-file')
  ) {
    return value;
  }

  const safeWidth =
    Number.isInteger(width) && width >= 1
      ? Math.min(width, MAX_PREVIEW_WIDTH)
      : 800;
  const safeQuality =
    Number.isInteger(quality) && quality >= 1 && quality <= 100 ? quality : 75;

  return `/images?src=${encodeURIComponent(value)}&w=${safeWidth}&q=${safeQuality}`;
}
