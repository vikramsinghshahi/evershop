import { describe, expect, it } from '@jest/globals';
import {
  gtmContainerSaveError,
  parseGtmContainerId
} from '../../services/googleTagManager.js';

const ID = 'GTM-5L6ZH2HZ';

describe('parseGtmContainerId', () => {
  it('accepts a container id and a pasted snippet', () => {
    expect(parseGtmContainerId(ID)).toBe(ID);
    expect(parseGtmContainerId(' gtm-5l6zh2hz ')).toBe(ID);
    expect(
      parseGtmContainerId(
        `<script async src="https://www.googletagmanager.com/gtm.js?id=${ID}"></script>`
      )
    ).toBe(ID);
  });

  it('treats a missing id as off', () => {
    expect(parseGtmContainerId(undefined)).toBeNull();
    expect(parseGtmContainerId(null)).toBeNull();
    expect(parseGtmContainerId('')).toBeNull();
    expect(parseGtmContainerId('   ')).toBeNull();
  });

  it('rejects Analytics and Ads ids', () => {
    expect(parseGtmContainerId('G-ABC123')).toBeNull();
    expect(parseGtmContainerId('AW-18586707029')).toBeNull();
    expect(parseGtmContainerId('GTM-')).toBeNull();
    expect(parseGtmContainerId("GTM-1');alert(1)")).toBeNull();
  });
});

describe('gtmContainerSaveError', () => {
  it('allows empty and rejects an id that is not a container', () => {
    expect(gtmContainerSaveError('')).toBeNull();
    expect(gtmContainerSaveError(null)).toBeNull();
    expect(gtmContainerSaveError('G-ABC123')).toMatch(/GTM-/);
    expect(gtmContainerSaveError('AW-18586707029')).toMatch(/GTM-/);
    expect(gtmContainerSaveError({ id: ID })).toMatch(/GTM-/);
  });
});
