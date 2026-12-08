import type { EvershopRequest } from '../../../../../types/request.js';
import type { EvershopResponse } from '../../../../../types/response.js';
import { guardTurnstile } from '../../../services/customer/turnstile/guardTurnstile.js';

export default async (
  request: EvershopRequest,
  response: EvershopResponse,
  next
) => {
  const allowed = await guardTurnstile(request, response);
  if (allowed) next();
};
