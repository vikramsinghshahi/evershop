import { orderLookupSteps } from '../../services/paypalEventResolve.js';

describe('orderLookupSteps', () => {
  it('stops at the PayPal order id for a capture, even when an invoice number is present', () => {
    expect(
      orderLookupSteps(
        {
          paypalOrderId: '5O190127TN364715T',
          invoiceNumber: '10021',
          captureId: '3C679366HH908993F'
        },
        'PAYMENT.CAPTURE.COMPLETED'
      )
    ).toEqual(['integration_order_id']);
  });

  it('uses the invoice number only when PayPal sent no order id', () => {
    expect(
      orderLookupSteps(
        { invoiceNumber: '10021', captureId: '3C679366HH908993F' },
        'PAYMENT.CAPTURE.COMPLETED'
      )
    ).toEqual(['capture', 'invoice']);
    expect(
      orderLookupSteps({ invoiceNumber: '10021' }, 'PAYMENT.CAPTURE.PENDING')
    ).toEqual(['invoice']);
  });

  it('does not attach a refund to an order by invoice number', () => {
    expect(
      orderLookupSteps(
        {
          paypalOrderId: '5O190127TN364715T',
          invoiceNumber: '10021',
          captureId: '3C679366HH908993F'
        },
        'PAYMENT.CAPTURE.REFUNDED'
      )
    ).toEqual(['integration_order_id', 'capture']);
    expect(
      orderLookupSteps(
        { invoiceNumber: '10021' },
        'PAYMENT.CAPTURE.REFUNDED'
      )
    ).toEqual([]);
  });

  it('keeps an approval on the PayPal order id alone', () => {
    expect(
      orderLookupSteps(
        { paypalOrderId: '5O190127TN364715T' },
        'CHECKOUT.ORDER.APPROVED'
      )
    ).toEqual(['integration_order_id']);
    expect(orderLookupSteps({}, 'PAYMENT.CAPTURE.DENIED')).toEqual([]);
  });
});
