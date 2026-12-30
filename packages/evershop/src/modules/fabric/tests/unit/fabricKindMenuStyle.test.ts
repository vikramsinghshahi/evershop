import { describe, expect, it } from '@jest/globals';
import { FABRIC_KINDS } from '../../services/fabricKind.js';
import {
  activeFabricKind,
  activeFabricKindCss,
  FABRIC_KIND_MENU_CSS
} from '../../services/fabricKindMenuStyle.js';

describe('fabric kind menu style', () => {
  it('reads the selected kind only on the fabric listing', () => {
    expect(activeFabricKind('https://s.test/fabrics?kind=Cotton')).toBe(
      'Cotton'
    );
    expect(activeFabricKind('https://s.test/fabrics/?kind=modal&od=asc')).toBe(
      'Modal'
    );
    for (const path of [
      '/fabrics',
      '/fabrics?kind=silk',
      '/fabrics?kind=Cotton&kind=Modal',
      '/accessories?kind=Cotton',
      '/fabrics/cotton-lawn?kind=Cotton'
    ]) {
      expect(activeFabricKind(`https://s.test${path}`)).toBeNull();
    }
    expect(activeFabricKind('nope')).toBeNull();
  });

  it('covers every kind and is safe inside a style tag', () => {
    FABRIC_KINDS.forEach((kind) => {
      expect(FABRIC_KIND_MENU_CSS).toContain(`kind=${kind}`);
      expect(activeFabricKindCss(kind)).toContain(`kind=${kind}`);
    });
    expect(activeFabricKindCss(null)).toBe('');
    expect(FABRIC_KIND_MENU_CSS).not.toContain('<');
    // Browsers drop a rule that nests :has() inside :has().
    expect(FABRIC_KIND_MENU_CSS).not.toMatch(/:has\([^)]*:has\(/);
  });
});
