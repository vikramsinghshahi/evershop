import React from 'react';
import {
  adsWindow,
  installGoogleAds
} from '../../../../base/services/googleAdsClient.js';
import { buildGoogleAdsConversion } from '../../../../setting/services/googleAdsTag.js';

interface GoogleAdsConversionProps {
  setting?: {
    googleAdsId?: string | null;
    googleAdsConversionLabel?: string | null;
  } | null;
  order?: {
    uuid?: string | null;
    currency?: string | null;
    grandTotal?: { value?: number | null } | null;
    paymentStatus?: { code?: string | null } | null;
  } | null;
}

/**
 * Sends one Google Ads conversion for this order. The order total and currency
 * come from the order itself. A missing id, label, total, or currency skips
 * the event. The order uuid is the transaction id, so a refresh of this page
 * is the same conversion in Ads. A failed, canceled, or refunded payment is
 * not sent.
 */
export default function GoogleAdsConversion({
  setting,
  order
}: GoogleAdsConversionProps) {
  const adsId = setting?.googleAdsId;
  const label = setting?.googleAdsConversionLabel;
  const transactionId = order?.uuid;
  const currency = order?.currency;
  const value = order?.grandTotal?.value;
  const paymentStatusCode = order?.paymentStatus?.code;

  React.useEffect(() => {
    const conversion = buildGoogleAdsConversion({
      adsId,
      label,
      value,
      currency,
      transactionId,
      paymentStatusCode
    });
    if (!conversion) return;

    const w = adsWindow();
    const fired = (w.__evershopAdsConversions ??= {});
    if (fired[conversion.transactionId]) return;

    installGoogleAds(conversion.adsId);
    if (typeof w.gtag !== 'function') return;

    fired[conversion.transactionId] = conversion.sendTo;
    w.gtag('event', 'conversion', {
      send_to: conversion.sendTo,
      value: conversion.value,
      currency: conversion.currency,
      transaction_id: conversion.transactionId
    });
  }, [adsId, label, value, currency, transactionId, paymentStatusCode]);

  return null;
}

export const layout = {
  areaId: 'checkoutSuccessPageLeft',
  sortOrder: 50
};

export const query = `
  query Query {
    setting {
      googleAdsId
      googleAdsConversionLabel
    }
    order(uuid: getContextValue('orderId')) {
      uuid
      currency
      grandTotal {
        value
      }
      paymentStatus {
        code
      }
    }
  }
`;
