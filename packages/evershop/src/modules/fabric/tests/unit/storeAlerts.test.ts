import { describe, expect, it } from '@jest/globals';
import Handlebars from 'handlebars';
import { registerEmailTemplates } from '../../../../lib/mail/templates/index.js';
import {
  buildNewCustomerAlert,
  buildNewOrderAlert,
  buildPaymentFailedAlert,
  describeOrderItem,
  type ShopAlertSource
} from '../../services/storeAlerts/shopAlerts.js';
import {
  deliverStoreAlert,
  eventId,
  formatDateTime,
  formatMoney,
  isStoreAlertEnabled,
  oneLine,
  STORE_ALERT_TEMPLATE,
  type StoreAlert,
  type StoreAlertDeps,
  type StoreAlertEmail
} from '../../services/storeAlerts/storeAlert.js';

const context = { locale: 'en', timeZone: 'Asia/Kolkata' };

const alert: StoreAlert = {
  subject: 'Hello\nthere',
  heading: 'Heading',
  intro: 'Intro',
  fields: [{ label: 'Name', value: '<b>Asha</b>' }],
  action: { path: '/admin/customers', label: 'Open' },
  replyTo: 'asha@example.com',
  replyName: 'Asha'
};

function harness(overrides: Partial<StoreAlertDeps> = {}) {
  const sent: { key: string; email: StoreAlertEmail }[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const deps: StoreAlertDeps = {
    readConfig: () => undefined,
    getStoreEmail: async () => ' store@example.com ',
    getContext: async () => context,
    getBaseUrl: () => 'https://shop.test',
    send: async (key, email) => {
      sent.push({ key, email });
    },
    warn: (message) => warnings.push(message),
    logError: (message) => errors.push(message),
    ...overrides
  };
  return { deps, sent, warnings, errors };
}

function render(data: Record<string, unknown>): string {
  const hbs = Handlebars.create();
  registerEmailTemplates(hbs, { translate: (key) => key });
  return hbs.compile(STORE_ALERT_TEMPLATE)({
    ...data,
    storeInfo: { storeName: 'Shop', address: {} },
    brand: { accentColor: '#000' }
  });
}

async function rendered(built: StoreAlert | null): Promise<string> {
  const { deps, sent } = harness();
  await deliverStoreAlert('store_new_order', async () => built, deps);
  return render(sent[0].email.data);
}

const order = {
  order_id: 7,
  uuid: 'order-uuid',
  order_number: '10007',
  currency: 'INR',
  customer_id: null,
  customer_email: 'asha@example.com',
  customer_full_name: null,
  coupon: 'SAVE',
  sub_total: '1000.0000',
  discount_amount: '100.0000',
  shipping_fee_incl_tax: '200.0000',
  tax_amount: '0.0000',
  grand_total: '1100.0000',
  shipping_note: 'Call first\nGate 2',
  shipping_address_id: 3,
  billing_address_id: 3,
  payment_method: 'razorpay',
  payment_method_name: 'Razorpay',
  shipping_method_data: { snapshot: { name: 'DTDC Lite' } },
  created_at: new Date('2026-12-30T10:00:00Z')
};

const address = {
  recipient: 'Asha Rao',
  address_line_1: '1 Mill Road',
  locality: 'Surat',
  telephone: '9999999999'
};

const printed = {
  product_sku: 'FABRIC-COTTON',
  product_name: 'Cotton',
  qty: 4,
  sale_unit: 'm',
  final_price: '250.0000',
  line_total: '1000.0000',
  variant_options: null,
  product_custom_options: JSON.stringify({
    printScale: 80,
    printFee: 50,
    design: {
      source: 'designer',
      name: 'Lotus',
      image: '/a.webp',
      layout: 'tile',
      rotation: 90,
      designSku: 'D-00006',
      designerName: 'Meera'
    }
  })
};

function source(
  tables: Record<string, any[] | (() => any[])>,
  overrides: Partial<ShopAlertSource> = {}
): ShopAlertSource {
  return {
    query: async (sql) => {
      const table = /FROM "(\w+)"/.exec(sql)?.[1] ?? '';
      const found = tables[table] ?? [];
      return typeof found === 'function' ? found() : found;
    },
    formatAddress: async () => ['Asha Rao', '1 Mill Road'],
    wait: async () => {},
    ...overrides
  };
}

const value = (built: StoreAlert | null, label: string) =>
  built?.fields.find((field) => field.label === label)?.value;

describe('deliverStoreAlert', () => {
  it('sends to the store email with a reply address and admin link', async () => {
    const { deps, sent } = harness();
    expect(
      await deliverStoreAlert('store_new_order', async () => alert, deps)
    ).toBe('sent');
    expect(sent[0].key).toBe('store_new_order');
    expect(sent[0].email).toMatchObject({
      to: 'store@example.com',
      subject: 'Hello there',
      replyTo: 'asha@example.com',
      locale: 'en'
    });
    const html = render(sent[0].email.data);
    expect(html).toContain('https://shop.test/admin/customers');
    expect(html).toContain('&lt;b&gt;Asha&lt;/b&gt;');
    expect(html).toContain('write to Asha');
    expect(html).not.toContain('>Items<');
  });

  it('does nothing when the alert is switched off', async () => {
    const { deps, sent } = harness({ readConfig: () => ({ enabled: false }) });
    let built = false;
    const result = await deliverStoreAlert(
      'store_new_order',
      async () => {
        built = true;
        return alert;
      },
      deps
    );
    expect(result).toBe('disabled');
    expect(built).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('treats only explicit off values as disabled', () => {
    for (const on of [undefined, null, {}, { enabled: true }, 'x']) {
      expect(isStoreAlertEnabled(on)).toBe(true);
    }
    for (const off of [false, { enabled: false }, { enabled: 'false' }]) {
      expect(isStoreAlertEnabled(off)).toBe(false);
    }
  });

  it('skips and warns without a store email or content', async () => {
    const missing = harness({ getStoreEmail: async () => null });
    expect(
      await deliverStoreAlert(
        'store_new_order',
        async () => alert,
        missing.deps
      )
    ).toBe('skipped');
    expect(missing.warnings[0]).toContain('store email');
    const empty = harness();
    expect(
      await deliverStoreAlert('store_new_order', async () => null, empty.deps)
    ).toBe('skipped');
    expect(empty.sent).toHaveLength(0);
  });

  it('logs failures and never throws', async () => {
    const { deps, errors } = harness({
      send: async () => {
        throw new Error('Resend API key is not set.');
      }
    });
    expect(
      await deliverStoreAlert('store_new_order', async () => alert, deps)
    ).toBe('failed');
    expect(errors[0]).toContain('Resend API key');
    const broken = harness({
      logError: () => {
        throw new Error('logger down');
      }
    });
    expect(
      await deliverStoreAlert(
        'store_new_order',
        async () => {
          throw new Error('db down');
        },
        broken.deps
      )
    ).toBe('failed');
  });

  it('drops an invalid reply address', async () => {
    const { deps, sent } = harness();
    await deliverStoreAlert(
      'store_new_order',
      async () => ({ ...alert, replyTo: 'a@b.com, c@d.com' }),
      deps
    );
    expect(sent[0].email.replyTo).toBeUndefined();
    expect(render(sent[0].email.data)).not.toContain('Reply to this email');
  });
});

describe('formatting', () => {
  it('survives bad input', () => {
    const bad = { locale: 'en_US!', timeZone: 'Nowhere' };
    expect(formatDateTime('2026-12-30T10:00:00Z', bad)).toContain('UTC');
    expect(formatDateTime('nope', context)).toBe('');
    expect(formatDateTime(null, context)).toBe('');
    expect(formatMoney('12.5', 'rupees', bad)).toBe('12.50 RUPEES');
    expect(formatMoney(null, null, bad)).toBe('0.00');
    expect(oneLine('x'.repeat(300))).toHaveLength(150);
    expect([0, -1, 1.5, 'abc', null, 1e12].map(eventId)).toEqual(
      Array(6).fill(null)
    );
    expect(eventId('12')).toBe(12);
  });
});

describe('new customer alert', () => {
  it('includes name, email and signup time but no password', async () => {
    const built = await buildNewCustomerAlert(
      {
        uuid: 'c-1',
        email: 'asha@example.com',
        full_name: 'Asha Rao',
        password: 'hashed-secret',
        created_at: '2026-12-30T10:00:00Z'
      },
      context
    );
    expect(built?.subject).toBe('New customer: Asha Rao');
    expect(value(built, 'Signed up')).toContain('3:30');
    expect(built?.action.path).toBe('/admin/customers/edit/c-1');
    expect(built?.replyTo).toBe('asha@example.com');
    expect(JSON.stringify(built)).not.toContain('hashed-secret');
  });

  it('ignores an event without an email', async () => {
    expect(await buildNewCustomerAlert({}, context)).toBeNull();
    expect(await buildNewCustomerAlert(null, context)).toBeNull();
  });
});

describe('new order alert', () => {
  const tables = {
    order: [order],
    order_item: [printed],
    order_address: [address]
  };

  it('describes the order, the print and the delivery', async () => {
    const built = await buildNewOrderAlert(
      { order_id: 7 },
      context,
      source(tables)
    );
    expect(built?.subject).toBe('New order #10007 for ₹1,100');
    expect(value(built, 'Customer')).toBe('Asha Rao');
    expect(value(built, 'Account')).toBe('Guest');
    expect(value(built, 'Payment method')).toBe('Razorpay');
    expect(value(built, 'Shipping method')).toBe('DTDC Lite');
    expect(built?.items?.[0].details).toEqual(
      expect.arrayContaining([
        'Quantity: 4 m × ₹250',
        'Design: Lotus by Meera (D-00006)',
        'Print scale: 80%',
        'Printing fee: ₹50 each, included in the price'
      ])
    );
    expect(built?.totals?.map((row) => row.label)).toEqual([
      'Subtotal',
      'Discount (SAVE)',
      'Shipping',
      'Total'
    ]);
    expect(built?.blocks).toEqual([
      {
        label: 'Shipping address',
        lines: ['Asha Rao', '1 Mill Road', 'Phone: 9999999999']
      },
      { label: 'Customer note', lines: ['Call first', 'Gate 2'] }
    ]);
    expect(built?.action.path).toBe('/admin/order/edit/order-uuid');
    const html = await rendered(built);
    expect(html).toContain('Lotus by Meera');
    expect(html).toContain('Call first<br>Gate 2');
  });

  it('still sends when the address cannot be formatted', async () => {
    const built = await buildNewOrderAlert(
      { order_id: 7 },
      context,
      source(tables, {
        formatAddress: async () => {
          throw new Error('no format');
        }
      })
    );
    expect(built?.blocks?.[0].lines).toContain('Surat');
  });

  it('handles an order with no address, note or items', async () => {
    const bare = {
      ...order,
      shipping_address_id: null,
      billing_address_id: null,
      shipping_note: null,
      shipping_method_data: null
    };
    const built = await buildNewOrderAlert(
      { order_id: 7 },
      context,
      source({ order: [bare] })
    );
    expect(built?.blocks).toEqual([]);
    expect(built?.intro).toContain('asha@example.com');
    expect(await rendered(built)).toContain('View order');
  });

  it('ignores unknown orders', async () => {
    expect(
      await buildNewOrderAlert({ order_id: 7 }, context, source({}))
    ).toBeNull();
    expect(
      await buildNewOrderAlert({ order_id: 'x' }, context, source(tables))
    ).toBeNull();
  });

  it('describes plain cloth, swatches and malformed options', () => {
    const describeWith = (options: unknown, extra = {}) =>
      describeOrderItem(
        { ...printed, product_custom_options: options, ...extra },
        'INR',
        context
      ).details;
    expect(describeWith('{"mode":"plain"}')).toContain('Fabric only, no print');
    expect(
      describeWith('{"mode":"plain","orderSize":"test"}', { qty: 1 })
    ).toEqual(
      expect.arrayContaining([
        'Quantity: 1 swatch × ₹250',
        'Size: Test swatch 20×20 cm'
      ])
    );
    expect(
      describeWith('{broken', {
        sale_unit: null,
        variant_options: '[{"attribute_name":"Size","option_text":"M"}]'
      })
    ).toEqual(['SKU: FABRIC-COTTON', 'Size: M', 'Quantity: 4 × ₹250']);
  });
});

describe('payment failed alert', () => {
  const event = {
    order_id: 7,
    payment_status: 'razorpay_failed',
    failed_at: '2026-12-30T10:00:00+00:00'
  };

  it('reports the provider and the logged failure', async () => {
    const built = await buildPaymentFailedAlert(
      event,
      context,
      source({
        order: [order],
        order_address: [address],
        order_activity: [
          { comment: 'Razorpay payment failed. Transaction ID: pay_1' }
        ]
      })
    );
    expect(built?.subject).toBe('Razorpay payment failed for order #10007');
    expect(value(built, 'Amount')).toBe('₹1,100');
    expect(value(built, 'Phone')).toBe('9999999999');
    expect(value(built, 'Details')).toContain('pay_1');
    expect(built?.replyTo).toBe('asha@example.com');
  });

  it('waits once for a late PayPal note', async () => {
    let reads = 0;
    const built = await buildPaymentFailedAlert(
      { ...event, payment_status: 'paypal_failed' },
      context,
      source({
        order: [order],
        order_activity: () =>
          ++reads > 1 ? [{ comment: 'PayPal payment failed: declined' }] : []
      })
    );
    expect(value(built, 'Details')).toBe('PayPal payment failed: declined');
  });

  it('falls back to a general reason and ignores other statuses', async () => {
    const built = await buildPaymentFailedAlert(
      event,
      context,
      source({ order: [order] })
    );
    expect(value(built, 'Details')).toBe('Razorpay reported a failed payment.');
    expect(
      await buildPaymentFailedAlert(
        { ...event, payment_status: 'toString' },
        context,
        source({ order: [order] })
      )
    ).toBeNull();
  });
});
