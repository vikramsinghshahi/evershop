import type { PoolClient } from 'pg';
import { pool } from '../../../lib/postgres/connection.js';

export const FIRST_ORDER_COUPON = 'FIRST20';

export const LOGIN_REQUIRED = 'Log in to use this first-order coupon.';
export const NOT_FIRST_ORDER = 'This coupon is only for a first order.';
export const COUPON_UNAVAILABLE =
  'This first-order coupon cannot be used on this cart.';

/** Statuses that mean money was taken or is being held. */
export const PAID_PAYMENT_STATUSES = [
  'paid',
  'cod_captured',
  'cod_refunded',
  'cod_partial_refunded',
  'razorpay_authorized',
  'razorpay_captured',
  'razorpay_refunded',
  'razorpay_partial_refunded',
  'paypal_authorized',
  'paypal_captured',
  'paypal_pending',
  'paypal_refunded',
  'paypal_partial_refunded',
  'stripe_authorized',
  'stripe_captured',
  'stripe_refunded',
  'stripe_partial_refunded'
] as const;

type Queryable = {
  query: (
    sql: string,
    params?: unknown[]
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

export function isFirstOrderCoupon(
  coupon: {
    user_condition?: unknown;
    userCondition?: unknown;
  } | null
): boolean {
  if (!coupon) {
    return false;
  }
  const raw = coupon.user_condition ?? coupon.userCondition;
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const flag =
    (raw as { first_order?: unknown; firstOrder?: unknown }).first_order ??
    (raw as { firstOrder?: unknown }).firstOrder;
  return flag === true || flag === 1 || flag === '1' || flag === 'true';
}

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * An order uses up the first-order coupon unless it was cancelled before
 * any capture or refund. An open unpaid order still counts, so a second
 * checkout cannot take the discount while the first order is waiting.
 */
export function orderBlocksFirstCoupon(
  order: { status?: unknown; payment_status?: unknown },
  paidTransaction: boolean
): boolean {
  const canceled =
    order.status === 'canceled' || order.payment_status === 'canceled';
  if (!canceled) {
    return true;
  }
  if (paidTransaction) {
    return true;
  }
  return PAID_PAYMENT_STATUSES.includes(
    order.payment_status as (typeof PAID_PAYMENT_STATUSES)[number]
  );
}

async function customerEmail(
  db: Queryable,
  customerId: number
): Promise<string> {
  const result = await db.query(
    `SELECT "email", "status" FROM "customer" WHERE "customer_id" = $1`,
    [customerId]
  );
  const row = result.rows[0];
  if (!row || Number(row.status) !== 1) {
    return '';
  }
  return normalizeEmail(row.email);
}

/**
 * True when this logged-in customer may still use the first-order coupon.
 * Matches both the account and the account email, so a guest order placed
 * earlier with the same email also counts.
 */
export async function customerMayUseFirstOrderCoupon(
  customerId: unknown,
  db: Queryable = pool
): Promise<boolean> {
  const id = Number(customerId);
  if (!Number.isInteger(id) || id <= 0) {
    return false;
  }
  const email = await customerEmail(db, id);
  if (!email) {
    return false;
  }
  const previous = await db.query(
    `SELECT LOWER(BTRIM("email")) AS email
       FROM "fabric_customer_email"
      WHERE "customer_id" = $1`,
    [id]
  );
  const emails = [
    email,
    ...previous.rows
      .map((row) => normalizeEmail(row.email))
      .filter((value) => value && value !== email)
  ];
  const orders = await db.query(
    `SELECT o."order_id", o."status", o."payment_status",
            EXISTS (
              SELECT 1 FROM "payment_transaction" pt
               WHERE pt."payment_transaction_order_id" = o."order_id"
                 AND pt."payment_action" IN ('capture', 'refund')
            ) AS paid_transaction
       FROM "order" o
      WHERE o."customer_id" = $1
         OR LOWER(BTRIM(o."customer_email")) = ANY($2::text[])`,
    [id, emails]
  );
  return !orders.rows.some((row) =>
    orderBlocksFirstCoupon(row, isPaidTransaction(row.paid_transaction))
  );
}

export function isPaidTransaction(value: unknown): boolean {
  return value === true || value === 't' || value === 'true' || value === 1;
}

export async function lockCustomerForCoupon(
  connection: PoolClient,
  customerId: number
): Promise<void> {
  await connection.query(
    `SELECT "customer_id" FROM "customer" WHERE "customer_id" = $1 FOR UPDATE`,
    [customerId]
  );
}

export async function loadCouponRow(
  code: unknown,
  db: Queryable = pool
): Promise<Record<string, unknown> | null> {
  if (typeof code !== 'string' || !code.trim()) {
    return null;
  }
  const result = await db.query(
    `SELECT "coupon", "user_condition", "status", "discount_amount", "discount_type"
       FROM "coupon" WHERE "coupon" = $1`,
    [code.trim()]
  );
  return result.rows[0] ?? null;
}

export async function assertFirstOrderCoupon(
  couponCode: unknown,
  customerId: unknown,
  db: Queryable = pool
): Promise<void> {
  const coupon = await loadCouponRow(couponCode, db);
  if (!isFirstOrderCoupon(coupon)) {
    return;
  }
  const id = Number(customerId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(LOGIN_REQUIRED);
  }
  if (!(await customerMayUseFirstOrderCoupon(id, db))) {
    throw new Error(NOT_FIRST_ORDER);
  }
}
