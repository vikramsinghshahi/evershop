import {
  callerOwnsPaypalOrder,
  paypalCallerFromRequest
} from '../../services/paypalOrderOwner.js';

describe('callerOwnsPaypalOrder', () => {
  it('lets the signed-in customer pay their own order', () => {
    expect(
      callerOwnsPaypalOrder(
        { customer_id: '12', sid: 'old-session' },
        { customerId: 12, sessionId: 'new-session' }
      )
    ).toBe(true);
  });

  it('lets a guest pay when the browser session matches', () => {
    expect(
      callerOwnsPaypalOrder(
        { customer_id: null, sid: 'session-abc' },
        { customerId: null, sessionId: 'session-abc' }
      )
    ).toBe(true);
  });

  it('refuses a customer order when only the session matches', () => {
    expect(
      callerOwnsPaypalOrder(
        { customer_id: 12, sid: 'session-abc' },
        { customerId: 13, sessionId: 'session-abc' }
      )
    ).toBe(false);
    expect(
      callerOwnsPaypalOrder(
        { customer_id: 12, sid: 'session-abc' },
        { sessionId: 'session-abc' }
      )
    ).toBe(false);
  });

  it('refuses a guest order with a missing, blank, or different session', () => {
    expect(
      callerOwnsPaypalOrder(
        { customer_id: null, sid: '' },
        { sessionId: '' }
      )
    ).toBe(false);
    expect(
      callerOwnsPaypalOrder({ sid: null }, { sessionId: null })
    ).toBe(false);
    expect(
      callerOwnsPaypalOrder(
        { sid: 'session-abc' },
        { sessionId: 'someone-else' }
      )
    ).toBe(false);
    expect(callerOwnsPaypalOrder({ sid: 'session-abc' }, undefined)).toBe(
      false
    );
  });

  it('refuses a customer id that is zero, fractional, or not a number', () => {
    expect(
      callerOwnsPaypalOrder({ customer_id: 0, sid: 'session-abc' }, { customerId: 0, sessionId: 'session-abc' })
    ).toBe(false);
    expect(
      callerOwnsPaypalOrder({ customer_id: '12abc' }, { customerId: '12abc' })
    ).toBe(false);
    expect(
      callerOwnsPaypalOrder({ customer_id: 12.5 }, { customerId: 12.5 })
    ).toBe(false);
  });
});

describe('paypalCallerFromRequest', () => {
  it('reads the signed-in customer and the page session', () => {
    expect(
      paypalCallerFromRequest({
        sessionID: 'session-abc',
        getCurrentCustomer: () => ({ customer_id: 12 })
      })
    ).toEqual({ customerId: 12, sessionId: 'session-abc' });
  });

  it('uses the API session id when the page session is absent', () => {
    expect(
      paypalCallerFromRequest({
        locals: { sessionID: 'session-abc', customer: { customer_id: 4 } }
      })
    ).toEqual({ customerId: 4, sessionId: 'session-abc' });
  });

  it('treats a non-string session id as no session', () => {
    expect(
      paypalCallerFromRequest({
        sessionID: ['session-abc'],
        getCurrentCustomer: () => undefined
      })
    ).toEqual({ customerId: undefined, sessionId: '' });
  });
});
