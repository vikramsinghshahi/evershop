/** Payment states where the items have left the cart and PayPal has not been paid. */
export const PAYPAL_HOLD_STATUSES = ['pending', 'paypal_failed'] as const;

export interface PaypalHoldOrder {
  orderId: number | string;
  uuid: string;
  orderNumber?: string;
  paymentMethod?: string | null;
  paymentStatus?: { code?: string | null } | null;
  grandTotal?: { text?: string | null } | null;
  items?: Array<{
    uuid?: string | null;
    productName?: string | null;
    qty?: number | null;
  }> | null;
}

/**
 * The newest unpaid PayPal order. Checkout closes the cart when the order is
 * created, so this is the order the empty cart should explain.
 */
export function paypalHolds<T extends PaypalHoldOrder>(
  orders: T[] | null | undefined
): T[] {
  const holds = (orders ?? []).filter((order) => {
    const code = order.paymentStatus?.code;
    return (
      order.paymentMethod === 'paypal' &&
      (code === 'pending' || code === 'paypal_failed')
    );
  });
  holds.sort((a, b) => Number(b.orderId) - Number(a.orderId));
  return holds;
}

export function latestPaypalHold<T extends PaypalHoldOrder>(
  orders: T[] | null | undefined
): T | undefined {
  return paypalHolds(orders)[0];
}
