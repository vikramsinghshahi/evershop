import { error } from '../../../../lib/log/logger.js';
import {
  OK,
  UNAUTHORIZED
} from '../../../../lib/util/httpStatus.js';
import { EvershopRequest } from '../../../../types/request.js';
import { EvershopResponse } from '../../../../types/response.js';
import { restorePaypalHold } from '../../services/pendingPaypalHold.js';

export default async (
  request: EvershopRequest,
  response: EvershopResponse,
  next
) => {
  try {
    const customer = request.getCurrentCustomer() as
      | { customer_id?: number }
      | undefined;
    if (!customer?.customer_id) {
      response.status(UNAUTHORIZED);
      response.json({
        error: {
          status: UNAUTHORIZED,
          message: 'Sign in to return these items to the cart.'
        }
      });
      return;
    }
    const result = await restorePaypalHold(
      customer.customer_id,
      request.body.order_id
    );
    if (!result.ok) {
      response.status(result.status);
      response.json({
        error: { status: result.status, message: result.message }
      });
      return;
    }
    response.status(OK);
    response.json({ data: {} });
  } catch (err) {
    error(err);
    next(err);
  }
};
