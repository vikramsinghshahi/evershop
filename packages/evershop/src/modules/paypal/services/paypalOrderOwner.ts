export interface PaypalOrderOwner {
  customer_id?: unknown;
  sid?: unknown;
}

export interface PaypalCaller {
  customerId?: unknown;
  sessionId?: unknown;
}

/**
 * A pending PayPal order may be started or canceled only by its owner.
 * An order placed while signed in belongs to that customer. A guest order
 * belongs to the browser session that created it. An empty session never
 * matches an empty order sid.
 */
export function callerOwnsPaypalOrder(
  order: PaypalOrderOwner | null | undefined,
  caller: PaypalCaller | null | undefined
): boolean {
  const orderCustomer = customerKey(order?.customer_id);
  if (orderCustomer === 'invalid') {
    return false;
  }
  if (typeof orderCustomer === 'number') {
    return positiveInt(caller?.customerId) === orderCustomer;
  }
  const orderSid = cleanSid(order?.sid);
  const callerSid = cleanSid(caller?.sessionId);
  return orderSid !== '' && orderSid === callerSid;
}

function customerKey(raw: unknown): number | 'guest' | 'invalid' {
  if (raw === undefined || raw === null || raw === '') {
    return 'guest';
  }
  return positiveInt(raw) ?? 'invalid';
}

export function paypalCallerFromRequest(request: {
  sessionID?: unknown;
  locals?: { sessionID?: unknown; customer?: { customer_id?: unknown } };
  getCurrentCustomer?: () => { customer_id?: unknown } | null | undefined;
}): PaypalCaller {
  const customer =
    request.getCurrentCustomer?.() ?? request.locals?.customer ?? undefined;
  const sessionId = request.sessionID ?? request.locals?.sessionID;
  return {
    customerId: customer?.customer_id,
    sessionId: typeof sessionId === 'string' ? sessionId : ''
  };
}

function positiveInt(raw: unknown): number | null {
  const text =
    typeof raw === 'number'
      ? Number.isFinite(raw)
        ? String(raw)
        : ''
      : typeof raw === 'string'
        ? raw.trim()
        : '';
  if (!/^[1-9]\d*$/.test(text)) {
    return null;
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value)) {
    return null;
  }
  return value;
}

function cleanSid(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}
