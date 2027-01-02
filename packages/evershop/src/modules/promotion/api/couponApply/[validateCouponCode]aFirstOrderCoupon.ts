import {
  INVALID_PAYLOAD,
  UNAUTHORIZED
} from '../../../../lib/util/httpStatus.js';
import type { EvershopRequest } from '../../../../types/request.js';
import type { EvershopResponse } from '../../../../types/response.js';
import {
  isFirstOrderCoupon,
  loadCouponRow,
  LOGIN_REQUIRED
} from '../../../fabric/services/firstOrderCoupon.js';
import { rejectIneligibleFirstOrderCoupon } from '../../../fabric/services/firstOrderCouponApply.js';
import { stampCustomerOnCart } from '../../../fabric/services/firstOrderCouponCart.js';

export default async (
  request: EvershopRequest,
  response: EvershopResponse,
  next: () => void
) => {
  const coupon = await loadCouponRow(request.body?.coupon);
  if (!isFirstOrderCoupon(coupon)) {
    next();
    return;
  }
  const customer = request.getCurrentCustomer();
  if (!customer?.customer_id) {
    response.status(UNAUTHORIZED).json({
      error: { message: LOGIN_REQUIRED, status: UNAUTHORIZED }
    });
    return;
  }
  const reason = await rejectIneligibleFirstOrderCoupon(
    request.body.coupon,
    customer.customer_id
  );
  if (reason) {
    response.status(INVALID_PAYLOAD).json({
      error: { message: reason, status: INVALID_PAYLOAD }
    });
    return;
  }
  const cartId = Array.isArray(request.params.cart_id)
    ? request.params.cart_id[0]
    : request.params.cart_id;
  if (typeof cartId === 'string') {
    await stampCustomerOnCart(cartId, customer);
  }
  next();
};
