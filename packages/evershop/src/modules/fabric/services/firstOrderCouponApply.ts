import { assertFirstOrderCoupon, NOT_FIRST_ORDER } from './firstOrderCoupon.js';

export async function rejectIneligibleFirstOrderCoupon(
  couponCode: unknown,
  customerId: unknown
): Promise<string | null> {
  try {
    await assertFirstOrderCoupon(couponCode, customerId);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : NOT_FIRST_ORDER;
  }
}
