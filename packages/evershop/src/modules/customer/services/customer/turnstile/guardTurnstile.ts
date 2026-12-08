import { translate } from '../../../../../lib/locale/translate/translate.js';
import { SERVICE_UNAVAILABLE } from '../../../../../lib/util/httpStatus.js';
import type { EvershopRequest } from '../../../../../types/request.js';
import type { EvershopResponse } from '../../../../../types/response.js';
import { TURNSTILE_TOKEN_FIELD, TURNSTILE_UNAVAILABLE } from './turnstileConfig.js';
import {
  TurnstileVerificationError,
  verifyTurnstileToken
} from './verifyTurnstile.js';

/**
 * Shared gate for every route that accepts an email and password.
 * Sends the response itself when the token is rejected, and returns false
 * so the caller does not check the password.
 */
export async function guardTurnstile(
  request: EvershopRequest,
  response: EvershopResponse
): Promise<boolean> {
  try {
    const token = (request.body as Record<string, unknown> | undefined)?.[
      TURNSTILE_TOKEN_FIELD
    ];
    await verifyTurnstileToken(token, request.ip);
    return true;
  } catch (error) {
    const statusCode =
      error instanceof TurnstileVerificationError
        ? error.statusCode
        : SERVICE_UNAVAILABLE;
    const message =
      error instanceof TurnstileVerificationError
        ? error.message
        : TURNSTILE_UNAVAILABLE;
    response.status(statusCode).json({
      error: {
        status: statusCode,
        message: translate(message)
      }
    });
    return false;
  }
}
