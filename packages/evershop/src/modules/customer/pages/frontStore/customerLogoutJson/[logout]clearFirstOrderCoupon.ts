import type { EvershopRequest } from '../../../../../types/request.js';
import type { EvershopResponse } from '../../../../../types/response.js';
import { clearFirstOrderCouponForSession } from '../../../../fabric/services/firstOrderCouponCart.js';

export default async (
  request: EvershopRequest,
  response: EvershopResponse,
  next: () => void
) => {
  try {
    await clearFirstOrderCouponForSession(request.sessionID);
  } catch {
    // Logout already succeeded. A leftover coupon is still rejected at checkout.
  }
  next();
};
