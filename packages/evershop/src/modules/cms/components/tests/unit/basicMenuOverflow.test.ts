import { describe, expect, it } from '@jest/globals';
import { countFittingItems } from '../../basicMenuOverflow.js';

describe('countFittingItems', () => {
  const widths = [100, 100, 100, 100];

  it('keeps every item when the row fits', () => {
    expect(countFittingItems(widths, 4, 412, 80)).toBe(4);
  });

  it('reserves room for More when the row overflows', () => {
    // 80 + 8 slack + 2 * 104 = 296; a third item would need 400.
    expect(countFittingItems(widths, 4, 399, 80)).toBe(2);
    expect(countFittingItems(widths, 4, 400, 80)).toBe(3);
  });

  it('falls back to More alone when nothing fits beside it', () => {
    expect(countFittingItems(widths, 4, 50, 80)).toBe(0);
  });

  it('leaves unmeasured, empty, and single-item menus alone', () => {
    expect(countFittingItems(widths, 4, 0, 80)).toBe(4);
    expect(countFittingItems(widths, 4, NaN, 80)).toBe(4);
    expect(countFittingItems([], 4, 300, 80)).toBe(0);
    expect(countFittingItems([500], 4, 300, 80)).toBe(1);
  });
});
