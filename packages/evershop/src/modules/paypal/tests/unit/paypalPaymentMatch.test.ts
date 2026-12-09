import { matchPaypalPayment } from '../../services/paypalPaymentMatch.js';

describe('matchPaypalPayment', () => {
  const order = { grand_total: '6.8300', currency: 'EUR' };

  it('accepts the same total when the order stores extra decimal zeros', () => {
    const match = matchPaypalPayment(order, {
      amount: { currency_code: 'eur', value: '6.83' }
    });
    expect(match).toEqual({ ok: true, currency: 'EUR', value: '6.83' });
  });

  it('accepts a zero-decimal currency without forcing two places', () => {
    const match = matchPaypalPayment(
      { grand_total: '500.0000', currency: 'JPY' },
      { amount: { currency_code: 'JPY', value: '500' } }
    );
    expect(match).toEqual({ ok: true, currency: 'JPY', value: '500' });
  });

  it('accepts a zero total only when PayPal also reports zero', () => {
    expect(
      matchPaypalPayment(
        { grand_total: '0.0000', currency: 'USD' },
        { amount: { currency_code: 'USD', value: '0.00' } }
      ).ok
    ).toBe(true);
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'EUR', value: '0.00' }
      }).ok
    ).toBe(false);
  });

  it('rejects a smaller amount, another currency, and a blank amount', () => {
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'EUR', value: '1.00' }
      }).ok
    ).toBe(false);
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'USD', value: '6.83' }
      }).ok
    ).toBe(false);
    expect(matchPaypalPayment(order, { amount: { currency_code: 'EUR' } }).ok).toBe(
      false
    );
    expect(matchPaypalPayment(order, {}).ok).toBe(false);
    expect(matchPaypalPayment(order, null).ok).toBe(false);
  });

  it('rejects text, grouped digits, a negative value, and extra fractional digits', () => {
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'EUR', value: '6.83 EUR' }
      }).ok
    ).toBe(false);
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'EUR', value: '1,006.83' }
      }).ok
    ).toBe(false);
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'EUR', value: '-6.83' }
      }).ok
    ).toBe(false);
    expect(
      matchPaypalPayment(order, {
        amount: { currency_code: 'EUR', value: '6.825' }
      }).ok
    ).toBe(false);
    expect(
      matchPaypalPayment(
        { grand_total: 500, currency: 'JPY' },
        { amount: { currency_code: 'JPY', value: '500.4' } }
      ).ok
    ).toBe(false);
  });

  it('rejects an order that has no usable total or currency', () => {
    expect(
      matchPaypalPayment(
        { grand_total: 'nope', currency: 'EUR' },
        { amount: { currency_code: 'EUR', value: '6.83' } }
      ).ok
    ).toBe(false);
    expect(
      matchPaypalPayment(
        { grand_total: '6.83', currency: '' },
        { amount: { currency_code: 'EUR', value: '6.83' } }
      ).ok
    ).toBe(false);
    expect(matchPaypalPayment(undefined, { amount: { currency_code: 'EUR', value: '1.00' } }).ok).toBe(
      false
    );
  });
});
