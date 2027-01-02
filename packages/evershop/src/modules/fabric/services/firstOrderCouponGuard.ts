import { addProcessor } from '../../../lib/util/registry.js';
import type { Cart } from '../../checkout/services/cart/Cart.js';
import { hookBeforeCheckout } from '../../checkout/services/checkout.js';
import { getCartByUUID } from '../../checkout/services/getCartByUUID.js';
import { hookBeforeSaveOrder } from '../../checkout/services/orderCreator.js';
import { addOrderValidationRule } from '../../checkout/services/orderValidator.js';
import { hookBeforeUpdateCustomerData } from '../../customer/services/customer/updateCustomer.js';
import {
  assertFirstOrderCoupon,
  customerMayUseFirstOrderCoupon,
  isFirstOrderCoupon,
  loadCouponRow,
  lockCustomerForCoupon,
  LOGIN_REQUIRED,
  normalizeEmail,
  NOT_FIRST_ORDER
} from './firstOrderCoupon.js';

async function firstOrderValidator(
  cart: { getData: (key: string) => unknown },
  coupon: Record<string, unknown>
): Promise<boolean> {
  if (!isFirstOrderCoupon(coupon)) {
    return true;
  }
  return customerMayUseFirstOrderCoupon(cart.getData('customer_id'));
}

export function registerFirstOrderCoupon(): void {
  addProcessor(
    'couponValidatorFunctions',
    (validators: unknown) => [
      ...(Array.isArray(validators) ? validators : []),
      firstOrderValidator
    ],
    20
  );

  addOrderValidationRule({
    id: 'firstOrderCoupon',
    func: async (cart: Cart) => {
      const code = cart.getData('coupon');
      if (!code) {
        return true;
      }
      try {
        await assertFirstOrderCoupon(code, cart.getData('customer_id'));
        return true;
      } catch {
        return false;
      }
    },
    errorMessage: NOT_FIRST_ORDER
  });

  hookBeforeCheckout(async function firstOrderCheckout(_cartId, data) {
    const cart = await getCartByUUID(this.cartId);
    const code = cart.getData('coupon');
    const coupon = await loadCouponRow(code);
    if (!isFirstOrderCoupon(coupon)) {
      return;
    }
    if (!data?.customer?.id) {
      throw new Error(LOGIN_REQUIRED);
    }
    await assertFirstOrderCoupon(code, data.customer.id);
  });

  hookBeforeSaveOrder(async function firstOrderSave(cart, connection) {
    const code = cart.getData('coupon');
    const coupon = await loadCouponRow(code, connection);
    if (!isFirstOrderCoupon(coupon)) {
      return;
    }
    const customerId = Number(cart.getData('customer_id'));
    if (!Number.isInteger(customerId) || customerId <= 0) {
      throw new Error(LOGIN_REQUIRED);
    }
    await lockCustomerForCoupon(connection, customerId);
    await assertFirstOrderCoupon(code, customerId, connection);
  });

  hookBeforeUpdateCustomerData(async (uuid, data, connection) => {
    if (typeof data.email !== 'string') {
      return;
    }
    const nextEmail = normalizeEmail(data.email);
    if (!nextEmail) {
      return;
    }
    const current = await connection.query(
      `SELECT "customer_id", "email" FROM "customer" WHERE "uuid" = $1`,
      [uuid]
    );
    const row = current.rows[0];
    const previousEmail = normalizeEmail(row?.email);
    if (!row || !previousEmail || previousEmail === nextEmail) {
      return;
    }
    await connection.query(
      `INSERT INTO "fabric_customer_email" ("customer_id", "email")
       VALUES ($1, $2)
       ON CONFLICT ("customer_id", "email") DO NOTHING`,
      [row.customer_id, previousEmail]
    );
  });
}
