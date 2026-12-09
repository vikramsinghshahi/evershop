import { select } from '@evershop/postgres-query-builder';
import { warning } from '../../../lib/log/logger.js';
import { pool } from '../../../lib/postgres/connection.js';
import addOrderActivityLog from '../../oms/services/addOrderActivityLog.js';
import { updatePaymentStatus } from '../../oms/services/updatePaymentStatus.js';

const ALREADY_HELD_OR_SETTLED = new Set([
  'paypal_authorized',
  'paypal_captured',
  'paypal_pending',
  'paypal_refunded',
  'paypal_partial_refunded',
  'canceled'
]);

/**
 * Money arrived (or was reported) for a different amount or currency.
 * Leave the order unsettled and not cancelable: `paypal_pending` is excluded
 * from the abandonment cron and from the cart "put items back" action, so a
 * mismatched capture cannot restock the goods while PayPal holds the money.
 * A later capture for the real total can still settle the order.
 */
export async function holdUnmatchedPaypalPayment(
  order: { order_id?: number; uuid?: string },
  reason: string
): Promise<void> {
  if (!order?.order_id) {
    return;
  }
  const fresh = await select()
    .from('order')
    .where('order_id', '=', order.order_id)
    .load(pool);
  if (!fresh || ALREADY_HELD_OR_SETTLED.has(fresh.payment_status)) {
    return;
  }
  await updatePaymentStatus(fresh.order_id, 'paypal_pending');
  await addOrderActivityLog(
    fresh.order_id,
    `PayPal payment was not applied. ${reason}`,
    false,
    pool as any
  );
  warning(
    `PayPal payment for order ${fresh.uuid} was not applied. ${reason}`
  );
}
