import React from 'react';
import { parseGtmContainerId } from '../../../../setting/services/googleTagManager.js';

interface GoogleTagManagerProps {
  setting?: {
    gtmContainerId?: string | null;
  } | null;
}

type TagManagerWindow = Window & {
  dataLayer?: Array<Record<string, unknown>>;
  __evershopGtmLoaded?: string;
};

/**
 * Loads one Tag Manager container on every storefront page. The container's
 * own page-view trigger then sees each page. Analytics and Ads keep loading
 * from their own settings; this component does not call them.
 *
 * The effect runs from `body` so it fires in production. Head-area components
 * are not hydrated there.
 */
export default function GoogleTagManager({ setting }: GoogleTagManagerProps) {
  const containerId = parseGtmContainerId(setting?.gtmContainerId ?? '');

  React.useEffect(() => {
    if (!containerId || typeof document === 'undefined') return;
    const w = window as TagManagerWindow;
    if (w.__evershopGtmLoaded === containerId) return;
    if (document.querySelector(`script[src*="gtm.js?id=${containerId}"]`)) {
      w.__evershopGtmLoaded = containerId;
      return;
    }
    w.__evershopGtmLoaded = containerId;
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({
      'gtm.start': new Date().getTime(),
      event: 'gtm.js',
      page_path: `${window.location.pathname}${window.location.search}`,
      page_location: window.location.href,
      page_title: document.title
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(
      containerId
    )}`;
    document.head.appendChild(script);

    if (!document.querySelector('iframe[src*="googletagmanager.com/ns.html"]')) {
      const frame = document.createElement('iframe');
      frame.src = `https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(
        containerId
      )}`;
      frame.height = '0';
      frame.width = '0';
      frame.style.display = 'none';
      frame.style.visibility = 'hidden';
      frame.title = 'Google Tag Manager';
      document.body.appendChild(frame);
    }
  }, [containerId]);

  return null;
}

export const layout = {
  areaId: 'body',
  sortOrder: 3
};

export const query = `
  query Query {
    setting {
      gtmContainerId
    }
  }
`;
