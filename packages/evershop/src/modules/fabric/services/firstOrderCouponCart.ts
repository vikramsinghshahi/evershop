import { pool } from '../../../lib/postgres/connection.js';
import {
  isFirstOrderCoupon,
  loadCouponRow,
  LOGIN_REQUIRED,
  NOT_FIRST_ORDER
} from './firstOrderCoupon.js';
import { rejectIneligibleFirstOrderCoupon } from './firstOrderCouponApply.js';

type CartCouponRow = {
  cart_id: number;
  coupon: string | null;
  customer_id: number | null;
};

export async function loadActiveCartByUuid(
  cartUuid: unknown
): Promise<CartCouponRow | null> {
  if (typeof cartUuid !== 'string' || !cartUuid.trim()) {
    return null;
  }
  const result = await pool.query(
    `SELECT "cart_id", "coupon", "customer_id" FROM "cart"
      WHERE "uuid" = $1 AND "status" = TRUE LIMIT 1`,
    [cartUuid.trim()]
  );
  return (result.rows[0] as CartCouponRow | undefined) ?? null;
}

export async function stampCustomerOnCart(
  cartUuid: string,
  customer: {
    customer_id: number;
    email?: string;
    full_name?: string;
  }
): Promise<void> {
  await pool.query(
    `UPDATE "cart"
        SET "customer_id" = $1,
            "customer_email" = $2,
            "customer_full_name" = COALESCE($3, "customer_full_name")
      WHERE "uuid" = $4 AND "status" = TRUE`,
    [
      customer.customer_id,
      customer.email ?? null,
      customer.full_name ?? null,
      cartUuid
    ]
  );
}

export async function clearFirstOrderCouponForSession(
  sessionId: unknown
): Promise<void> {
  if (typeof sessionId !== 'string' || !sessionId) {
    return;
  }
  const cart = await pool.query(
    `SELECT "cart_id", "coupon" FROM "cart"
      WHERE "sid" = $1 AND "status" = TRUE LIMIT 1`,
    [sessionId]
  );
  const row = cart.rows[0];
  if (!row?.coupon) {
    return;
  }
  const coupon = await loadCouponRow(row.coupon);
  if (!isFirstOrderCoupon(coupon)) {
    return;
  }
  await pool.query(`UPDATE "cart" SET "coupon" = NULL WHERE "cart_id" = $1`, [
    row.cart_id
  ]);
}

export async function rejectFirstOrderCouponOnCart(
  cartUuid: unknown,
  customerId: unknown
): Promise<{ status: number; message: string } | null> {
  const cart = await loadActiveCartByUuid(cartUuid);
  if (!cart?.coupon) {
    return null;
  }
  const coupon = await loadCouponRow(cart.coupon);
  if (!isFirstOrderCoupon(coupon)) {
    return null;
  }
  const id = Number(customerId);
  if (!Number.isInteger(id) || id <= 0) {
    return { status: 401, message: LOGIN_REQUIRED };
  }
  const reason = await rejectIneligibleFirstOrderCoupon(cart.coupon, id);
  if (reason) {
    return { status: 400, message: reason || NOT_FIRST_ORDER };
  }
  return null;
}

export async function bindLoggedInCustomerToFirstOrderCart(
  cartUuid: unknown,
  customer: {
    customer_id?: number;
    email?: string;
    full_name?: string;
  } | null
): Promise<void> {
  if (typeof cartUuid !== 'string' || !customer?.customer_id) {
    return;
  }
  const cart = await loadActiveCartByUuid(cartUuid);
  if (!cart?.coupon) {
    return;
  }
  const coupon = await loadCouponRow(cart.coupon);
  if (!isFirstOrderCoupon(coupon)) {
    return;
  }
  await stampCustomerOnCart(cartUuid, {
    customer_id: customer.customer_id,
    email: customer.email,
    full_name: customer.full_name
  });
}
