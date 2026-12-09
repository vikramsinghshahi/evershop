import { select, update } from '@evershop/postgres-query-builder';
import { pool } from '../../../lib/postgres/connection.js';
import { buildUrl } from '../../../lib/router/buildUrl.js';
import { getBaseUrl } from '../../../lib/util/getBaseUrl.js';
import {
  INVALID_PAYLOAD,
  NOT_FOUND,
  SERVICE_UNAVAILABLE
} from '../../../lib/util/httpStatus.js';
import cancelOrder from '../../oms/services/cancelOrder.js';
import { findApprovalUrl } from './paypalPayload.js';
import { createStandaloneAxiosInstance } from './requester.js';

export type HoldActionResult =
  | { ok: true; approveUrl?: string; returnUrl?: string }
  | { ok: false; status: number; message: string };

async function loadCustomerHolds(customerId: number) {
  if (!customerId) {
    return [];
  }
  return select()
    .from('order')
    .where('customer_id', '=', customerId)
    .and('payment_method', '=', 'paypal')
    .and('payment_status', 'IN', ['pending', 'paypal_failed'])
    .execute(pool);
}

/**
 * Cancel the unpaid PayPal order and open its cart again. Same result as
 * the buyer clicking Cancel on the PayPal page.
 */
export async function restorePaypalHold(
  customerId: number,
  orderUuid: string
): Promise<HoldActionResult> {
  const holds = await loadCustomerHolds(customerId);
  const order = holds.find((row) => row.uuid === orderUuid);
  if (!order) {
    return {
      ok: false,
      status: NOT_FOUND,
      message: 'That unpaid PayPal order is no longer open.'
    };
  }
  // A retry can leave several unpaid orders on the same cart. Return every
  // one so the stock is released once and the cart can open again.
  for (const hold of holds) {
    await cancelOrder(
      hold.uuid,
      'Customer returned the unpaid PayPal order to the cart'
    );
  }
  const cartIds = [
    ...new Set(holds.map((hold) => hold.cart_id).filter(Boolean))
  ];
  for (const cartId of cartIds) {
    await update('cart')
      .given({ status: 1 })
      .where('cart_id', '=', cartId)
      .execute(pool);
  }
  return { ok: true };
}

/**
 * Send the buyer back to the PayPal approval page, or to the store return
 * page when PayPal already has an approval and the local order is still open.
 */
export async function resumePaypalHold(
  customerId: number,
  orderUuid: string
): Promise<HoldActionResult> {
  const holds = await loadCustomerHolds(customerId);
  const order = holds.find((row) => row.uuid === orderUuid);
  if (!order) {
    return {
      ok: false,
      status: NOT_FOUND,
      message: 'That unpaid PayPal order is no longer open.'
    };
  }
  if (order.payment_status !== 'pending' || !order.integration_order_id) {
    return {
      ok: false,
      status: INVALID_PAYLOAD,
      message: 'This payment cannot be continued. Put the items back in the cart.'
    };
  }
  for (const hold of holds) {
    if (hold.uuid === order.uuid) {
      continue;
    }
    await cancelOrder(hold.uuid, 'Replaced by a later PayPal checkout');
  }
  const axiosInstance = await createStandaloneAxiosInstance();
  const response = await axiosInstance.get(
    `/v2/checkout/orders/${order.integration_order_id}`,
    { validateStatus: (status: number) => status < 500 }
  );
  if (response.status >= 400) {
    return {
      ok: false,
      status: SERVICE_UNAVAILABLE,
      message: 'PayPal could not be reached. The order is still in My Orders.'
    };
  }
  const approveUrl = findApprovalUrl(response.data?.links);
  if (approveUrl && response.data?.status === 'PAYER_ACTION_REQUIRED') {
    return { ok: true, approveUrl };
  }
  if (response.data?.status === 'APPROVED' || response.data?.status === 'COMPLETED') {
    const returnUrl = `${getBaseUrl()}${buildUrl('paypalReturn', {
      order_id: order.uuid
    })}?token=${encodeURIComponent(order.integration_order_id)}`;
    return { ok: true, returnUrl };
  }
  return {
    ok: false,
    status: NOT_FOUND,
    message:
      'PayPal is no longer waiting for this payment. Put the items back in the cart.'
  };
}
