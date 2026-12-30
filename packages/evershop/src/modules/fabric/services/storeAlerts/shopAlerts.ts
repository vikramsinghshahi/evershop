import { layoutLabel } from '../designCatalog.js';
import { orderSizeFromOptions, orderSizeLabel } from '../orderSize.js';
import { isPlainFabricLine, parseStoredPrintOptions } from '../printScale.js';
import { isSaleUnit } from '../saleUnit.js';
import {
  blocks,
  eventId,
  fields,
  formatDateTime,
  formatMoney,
  oneLine,
  text,
  toAmount,
  type StoreAlert,
  type StoreAlertContext,
  type StoreAlertItem
} from './storeAlert.js';

type Row = Record<string, any>;

export interface ShopAlertSource {
  query: (sql: string, params: unknown[]) => Promise<Row[]>;
  formatAddress: (row: Row, locale: string) => Promise<string[]>;
  wait: (ms: number) => Promise<void>;
}

const ORDER_COLUMNS = `"order_id", "uuid", "order_number", "currency", "customer_id",
  "customer_email", "customer_full_name", "coupon", "sub_total", "discount_amount",
  "shipping_fee_incl_tax", "tax_amount", "grand_total", "shipping_note",
  "shipping_address_id", "billing_address_id", "payment_method",
  "payment_method_name", "shipping_method_data", "created_at"`;

const PAYMENT_FAILURES: Record<
  string,
  { provider: string; patterns: string[] }
> = {
  razorpay_failed: {
    provider: 'Razorpay',
    patterns: ['Razorpay payment failed%']
  },
  paypal_failed: {
    provider: 'PayPal',
    patterns: ['PayPal payment failed%', 'PayPal denied the payment capture%']
  }
};

function adminPath(base: string, uuid: unknown): string {
  return `${base}/${encodeURIComponent(text(uuid))}`;
}

/**
 * `createCustomer` emits before its transaction commits, so this reads the
 * event payload. Only the fields named here leave that payload.
 */
export async function buildNewCustomerAlert(
  event: Row | null | undefined,
  context: StoreAlertContext
): Promise<StoreAlert | null> {
  const email = text(event?.email);
  if (!event || !email) {
    return null;
  }
  const name = oneLine(event.full_name);
  return {
    subject: `New customer: ${name || email}`,
    heading: 'New customer registered',
    intro: `${name || email} created an account on your store.`,
    fields: fields([
      ['Name', name],
      ['Email', email],
      ['Signed up', formatDateTime(event.created_at, context)]
    ]),
    action: {
      path: text(event.uuid)
        ? adminPath('/admin/customers/edit', event.uuid)
        : '/admin/customers',
      label: 'View customer'
    },
    replyTo: email,
    replyName: name || email
  };
}

function parseJson(raw: unknown): any {
  if (typeof raw !== 'string') {
    return raw ?? null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function variantText(raw: unknown): string {
  const options = parseJson(raw);
  if (!Array.isArray(options)) {
    return '';
  }
  return options
    .map((option) => {
      const name = text(option?.attribute_name);
      const value = text(option?.option_text);
      return name && value ? `${name}: ${value}` : value;
    })
    .filter(Boolean)
    .join(', ');
}

function quantityText(qty: number, unit: unknown, swatch: boolean): string {
  if (swatch) {
    return `${qty} ${qty === 1 ? 'swatch' : 'swatches'}`;
  }
  if (unit === 'piece') {
    return `${qty} ${qty === 1 ? 'piece' : 'pieces'}`;
  }
  return isSaleUnit(unit) ? `${qty} ${unit}` : String(qty);
}

export function describeOrderItem(
  item: Row,
  currency: unknown,
  context: StoreAlertContext
): StoreAlertItem {
  const raw =
    item.product_custom_options &&
    typeof item.product_custom_options === 'object'
      ? JSON.stringify(item.product_custom_options)
      : text(item.product_custom_options);
  const plain = isPlainFabricLine(raw);
  const print = plain ? null : parseStoredPrintOptions(raw);
  const size = plain || print ? orderSizeFromOptions(raw) : 'linear';
  const swatch = size !== 'linear';
  const qty = toAmount(item.qty);
  const unitPrice = formatMoney(item.final_price, currency, context);

  const details: string[] = [];
  if (text(item.product_sku)) {
    details.push(`SKU: ${text(item.product_sku)}`);
  }
  const variants = variantText(item.variant_options);
  if (variants) {
    details.push(variants);
  }
  details.push(
    `Quantity: ${quantityText(qty, item.sale_unit, swatch)} × ${unitPrice}`
  );
  if (swatch) {
    details.push(`Size: ${orderSizeLabel(size)}`);
  }
  if (plain) {
    details.push('Fabric only, no print');
  }
  if (print) {
    const { design } = print;
    if (design) {
      const by =
        design.source === 'designer' && text(design.designerName)
          ? ` by ${text(design.designerName)}`
          : '';
      const sku = text(design.designSku) ? ` (${text(design.designSku)})` : '';
      const source =
        design.source === 'upload' ? ', uploaded by the customer' : '';
      details.push(
        `Design: ${text(design.name) || 'Untitled'}${by}${sku}${source}`
      );
      details.push(
        `Layout: ${layoutLabel(design.layout)}, rotation ${design.rotation}°`
      );
    }
    details.push(`Print scale: ${print.printScale}%`);
    if (design && print.printFee > 0) {
      details.push(
        `Printing fee: ${formatMoney(
          print.printFee,
          print.printFeeCurrency || currency,
          context
        )} each, included in the price`
      );
    }
  }

  return {
    name: text(item.product_name) || text(item.product_sku) || 'Item',
    details,
    amount: formatMoney(
      item.line_total ?? toAmount(item.final_price) * qty,
      currency,
      context
    )
  };
}

async function loadOrder(
  source: ShopAlertSource,
  event: Row | null | undefined
): Promise<Row | null> {
  const id = eventId(event?.order_id);
  if (!id) {
    return null;
  }
  const [order] = await source.query(
    `SELECT ${ORDER_COLUMNS} FROM "order" WHERE "order_id" = $1`,
    [id]
  );
  return order ?? null;
}

async function loadAddress(
  source: ShopAlertSource,
  id: unknown
): Promise<Row | null> {
  if (!eventId(id)) {
    return null;
  }
  const [row] = await source.query(
    `SELECT * FROM "order_address" WHERE "order_address_id" = $1`,
    [id]
  );
  return row ?? null;
}

async function addressLines(
  source: ShopAlertSource,
  row: Row,
  locale: string
): Promise<string[]> {
  let formatted: string[] = [];
  try {
    formatted = await source.formatAddress(row, locale);
  } catch {
    formatted = [];
  }
  if (!formatted?.length) {
    formatted = [
      row.recipient,
      row.organization,
      row.address_line_1,
      row.address_line_2,
      row.address_line_3,
      row.dependent_locality,
      row.locality,
      row.administrative_area,
      row.postal_code,
      row.country
    ].map(text);
  }
  const phone = text(row.telephone);
  return phone && !formatted.some((line) => line.includes(phone))
    ? [...formatted, `Phone: ${phone}`]
    : formatted;
}

function customerName(order: Row, address: Row | null): string {
  return oneLine(order.customer_full_name) || oneLine(address?.recipient);
}

function paymentMethod(order: Row): string {
  return text(order.payment_method_name) || text(order.payment_method);
}

export async function buildNewOrderAlert(
  event: Row | null | undefined,
  context: StoreAlertContext,
  source: ShopAlertSource
): Promise<StoreAlert | null> {
  const order = await loadOrder(source, event);
  if (!order) {
    return null;
  }
  const items = await source.query(
    `SELECT "product_sku", "product_name", "qty", "sale_unit", "final_price",
            "line_total", "variant_options", "product_custom_options"
       FROM "order_item" WHERE "order_item_order_id" = $1
      ORDER BY "order_item_id"`,
    [order.order_id]
  );
  const shipping = await loadAddress(source, order.shipping_address_id);
  const address =
    shipping ?? (await loadAddress(source, order.billing_address_id));

  const money = (value: unknown) => formatMoney(value, order.currency, context);
  const number = text(order.order_number) || String(order.order_id);
  const name = customerName(order, address);
  const email = text(order.customer_email);
  const total = money(order.grand_total);
  const coupon = text(order.coupon);
  const shippingMethod = text(
    parseJson(order.shipping_method_data)?.snapshot?.name
  );

  return {
    subject: `New order #${number} for ${total}`,
    heading: `New order #${number}`,
    intro: `${name || email || 'A customer'} placed an order for ${total}.`,
    fields: fields([
      ['Customer', name],
      ['Email', email],
      ['Account', order.customer_id ? 'Registered customer' : 'Guest'],
      ['Placed', formatDateTime(order.created_at, context)],
      ['Payment method', paymentMethod(order)],
      ['Shipping method', shippingMethod]
    ]),
    items: items.map((item) =>
      describeOrderItem(item, order.currency, context)
    ),
    totals: fields([
      ['Subtotal', money(order.sub_total)],
      [
        coupon ? `Discount (${coupon})` : 'Discount',
        toAmount(order.discount_amount) > 0
          ? `-${money(order.discount_amount)}`
          : ''
      ],
      ['Shipping', shipping ? money(order.shipping_fee_incl_tax) : ''],
      ['Tax', toAmount(order.tax_amount) > 0 ? money(order.tax_amount) : ''],
      ['Total', total]
    ]),
    blocks: blocks([
      [
        shipping ? 'Shipping address' : 'Billing address',
        address ? await addressLines(source, address, context.locale) : []
      ],
      ['Customer note', order.shipping_note]
    ]),
    action: {
      path: adminPath('/admin/order/edit', order.uuid),
      label: 'View order'
    },
    replyTo: email,
    replyName: name || email
  };
}

async function findFailure(
  source: ShopAlertSource,
  orderId: number,
  patterns: string[],
  failedAt: unknown
): Promise<string> {
  const [row] = await source.query(
    `SELECT "comment" FROM "order_activity"
      WHERE "order_activity_order_id" = $1
        AND "comment" LIKE ANY($2::text[])
        AND ($3::timestamptz IS NULL
             OR "created_at" >= $3::timestamptz - INTERVAL '1 minute')
      ORDER BY "order_activity_id" DESC LIMIT 1`,
    [orderId, patterns, text(failedAt) || null]
  );
  return text(row?.comment);
}

export async function buildPaymentFailedAlert(
  event: Row | null | undefined,
  context: StoreAlertContext,
  source: ShopAlertSource
): Promise<StoreAlert | null> {
  const status = text(event?.payment_status);
  if (!Object.prototype.hasOwnProperty.call(PAYMENT_FAILURES, status)) {
    return null;
  }
  const failure = PAYMENT_FAILURES[status];
  const order = await loadOrder(source, event);
  if (!order) {
    return null;
  }
  const find = () =>
    findFailure(source, order.order_id, failure.patterns, event?.failed_at);
  let reason = await find();
  if (!reason) {
    // PayPal writes its activity note just after the status change commits.
    await source.wait(2000);
    reason = await find();
  }
  const address = await loadAddress(
    source,
    order.shipping_address_id ?? order.billing_address_id
  );
  const number = text(order.order_number) || String(order.order_id);
  const name = customerName(order, address);
  const email = text(order.customer_email);
  const amount = formatMoney(order.grand_total, order.currency, context);

  return {
    subject: `${failure.provider} payment failed for order #${number}`,
    heading: `Payment failed for order #${number}`,
    intro: `A ${failure.provider} payment of ${amount} did not go through. You may want to follow up with the customer or review the order.`,
    fields: fields([
      ['Order', `#${number}`],
      ['Customer', name],
      ['Email', email],
      ['Phone', address?.telephone],
      ['Amount', amount],
      ['Payment method', failure.provider],
      ['Failed', formatDateTime(event?.failed_at, context)],
      ['Details', reason || `${failure.provider} reported a failed payment.`]
    ]),
    action: {
      path: adminPath('/admin/order/edit', order.uuid),
      label: 'Review order'
    },
    replyTo: email,
    replyName: name || email
  };
}
