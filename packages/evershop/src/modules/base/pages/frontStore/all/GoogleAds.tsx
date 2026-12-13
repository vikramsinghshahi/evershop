import React from 'react';
import { installGoogleAds } from '../../../services/googleAdsClient.js';

interface GoogleAdsProps {
  setting?: {
    googleAdsId?: string | null;
  } | null;
}

/**
 * Loads the Google Ads base tag on every storefront page when an Ads ID is
 * saved. The component sits in `body` for the same reason as Google Analytics:
 * head-area components are not hydrated in production, so an effect there
 * would never run for a real visitor.
 *
 * The conversion event is not sent from here. That happens once, on the order
 * confirmation page.
 */
export default function GoogleAds({ setting }: GoogleAdsProps) {
  const googleAdsId = setting?.googleAdsId;
  React.useEffect(() => {
    if (!googleAdsId) return;
    installGoogleAds(googleAdsId);
  }, [googleAdsId]);

  return null;
}

export const layout = {
  areaId: 'body',
  sortOrder: 2
};

export const query = `
  query Query {
    setting {
      googleAdsId
    }
  }
`;
