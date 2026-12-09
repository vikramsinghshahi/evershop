export interface PaypalEventOrderKeys {
  paypalOrderId?: string;
  invoiceNumber?: string;
  captureId?: string;
}

export type PaypalOrderLookupStep = 'integration_order_id' | 'capture' | 'invoice';

/**
 * Which stored keys may identify the shop order for one webhook event.
 * A PayPal order id that is present is the only key for a payment event:
 * the sequential invoice number must not attach that event to a different
 * order. A refund may also use the capture id already stored on the order.
 * The invoice number is used only when PayPal did not send an order id.
 */
export function orderLookupSteps(
  keys: PaypalEventOrderKeys,
  eventType?: string
): PaypalOrderLookupStep[] {
  const refund = eventType === 'PAYMENT.CAPTURE.REFUNDED';
  const steps: PaypalOrderLookupStep[] = [];
  if (keys.paypalOrderId) {
    steps.push('integration_order_id');
    if (!refund) {
      return steps;
    }
  }
  if (keys.captureId) {
    steps.push('capture');
  }
  if (!refund && !keys.paypalOrderId && keys.invoiceNumber) {
    steps.push('invoice');
  }
  return steps;
}
