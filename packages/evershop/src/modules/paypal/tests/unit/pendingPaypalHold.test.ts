import { latestPaypalHold } from '../../services/latestPaypalHold.js';

describe('latestPaypalHold', () => {
  const pending = {
    orderId: 11,
    uuid: 'pending-order',
    paymentMethod: 'paypal',
    paymentStatus: { code: 'pending' }
  };
  const failed = {
    orderId: 12,
    uuid: 'failed-order',
    paymentMethod: 'paypal',
    paymentStatus: { code: 'paypal_failed' }
  };

  it('returns nothing when the customer has no unpaid PayPal order', () => {
    expect(latestPaypalHold(undefined)).toBeUndefined();
    expect(
      latestPaypalHold([
        {
          orderId: 4,
          uuid: 'paid',
          paymentMethod: 'paypal',
          paymentStatus: { code: 'paypal_captured' }
        },
        {
          orderId: 5,
          uuid: 'cod',
          paymentMethod: 'cod',
          paymentStatus: { code: 'pending' }
        }
      ])
    ).toBeUndefined();
  });

  it('keeps a waiting payment and a rejected payment, newest first', () => {
    expect(latestPaypalHold([pending, failed])?.uuid).toBe('failed-order');
    expect(latestPaypalHold([failed, pending])?.uuid).toBe('failed-order');
    expect(latestPaypalHold([pending])?.uuid).toBe('pending-order');
  });
});
