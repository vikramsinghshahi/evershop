import {
  INVALID_PAYLOAD,
  UNAUTHORIZED
} from '../../../../lib/util/httpStatus.js';
import type { EvershopRequest } from '../../../../types/request.js';
import type { EvershopResponse } from '../../../../types/response.js';
import {
  bindLoggedInCustomerToFirstOrderCart,
  rejectFirstOrderCouponOnCart
} from '../../../fabric/services/firstOrderCouponCart.js';

export default async (
  request: EvershopRequest,
  response: EvershopResponse,
  next: () => void
) => {
  const customer = request.getCurrentCustomer();
  const rejection = await rejectFirstOrderCouponOnCart(
    request.body?.cart_id,
    customer?.customer_id
  );
  if (!rejection) {
    await bindLoggedInCustomerToFirstOrderCart(
      request.body?.cart_id,
      customer
    );
    next();
    return;
  }
  const status = rejection.status === 401 ? UNAUTHORIZED : INVALID_PAYLOAD;
  response.status(status).json({
    error: { message: rejection.message, status }
  });
};
