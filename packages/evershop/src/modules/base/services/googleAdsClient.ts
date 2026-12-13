import {
  googleAdsBootstrapScript,
  parseGoogleAdsId
} from '../../setting/services/googleAdsTag.js';

type AdsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __evershopAdsLoaded?: string;
  __evershopAdsConversions?: Record<string, string>;
};

/**
 * Loads the Google Ads base tag once per page for this Ads id. Reuses an
 * existing gtag.js loader (for example the Analytics one) and only adds the
 * Ads `config` call. A repeat call for the same id does nothing, so a
 * re-mount does not send a second page view.
 */
export function installGoogleAds(adsId: string): void {
  if (typeof document === 'undefined') return;
  const id = parseGoogleAdsId(adsId);
  const script = id ? googleAdsBootstrapScript(id) : null;
  if (!script || !id) return;

  const w = window as AdsWindow;
  if (w.__evershopAdsLoaded === id) return;
  w.__evershopAdsLoaded = id;

  const loaderAlreadyPresent = document.querySelector(
    'script[src*="googletagmanager.com/gtag/js"]'
  );
  if (!loaderAlreadyPresent) {
    const loader = document.createElement('script');
    loader.async = true;
    loader.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
      id
    )}`;
    document.head.appendChild(loader);
  }

  const inline = document.createElement('script');
  inline.dataset.evershopAdsConfig = id;
  inline.text = script;
  document.head.appendChild(inline);
}

export function adsWindow(): AdsWindow {
  return window as AdsWindow;
}
