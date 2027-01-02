import type { EvershopRequest } from '../../../../../types/request.js';
import type { EvershopResponse } from '../../../../../types/response.js';
import { clearFirstOrderCouponForSession } from '../../../services/firstOrderCouponCart.js';

/**
 * A first-order coupon stays on the cart only while that customer is logged in.
 * Logging out removes it so a guest cannot keep the discount.
 */
export default async (
  request: EvershopRequest,
  response: EvershopResponse,
  next: () => void
) => {
  try {
    const customer = request.getCurrentCustomer();
    if (!customer?.customer_id) {
      await clearFirstOrderCouponForSession(request.sessionID);
    }
  } catch {
    // A cart cleanup failure must not block the page.
  }
  next();
};
