import { describe, expect, it } from '@jest/globals';
import {
  customerMayUseFirstOrderCoupon,
  isFirstOrderCoupon,
  isPaidTransaction,
  normalizeEmail,
  orderBlocksFirstCoupon
} from '../../services/firstOrderCoupon.js';

describe('isFirstOrderCoupon', () => {
  it('reads the flag from stored or camelCase conditions', () => {
    expect(isFirstOrderCoupon({ user_condition: { first_order: true } })).toBe(
      true
    );
    expect(isFirstOrderCoupon({ userCondition: { firstOrder: 'true' } })).toBe(
      true
    );
    expect(isFirstOrderCoupon({ user_condition: { first_order: false } })).toBe(
      false
    );
    expect(isFirstOrderCoupon({ user_condition: {} })).toBe(false);
    expect(isFirstOrderCoupon(null)).toBe(false);
  });
});

describe('orderBlocksFirstCoupon', () => {
  it('blocks any order that was not cancelled', () => {
    expect(
      orderBlocksFirstCoupon(
        { status: 'new', payment_status: 'cod_pending' },
        false
      )
    ).toBe(true);
    expect(
      orderBlocksFirstCoupon(
        { status: 'processing', payment_status: 'razorpay_failed' },
        false
      )
    ).toBe(true);
  });

  it('allows a cancelled order that was never paid', () => {
    expect(
      orderBlocksFirstCoupon(
        { status: 'canceled', payment_status: 'canceled' },
        false
      )
    ).toBe(false);
  });

  it('blocks a cancelled order that was paid or refunded', () => {
    expect(
      orderBlocksFirstCoupon(
        { status: 'canceled', payment_status: 'canceled' },
        true
      )
    ).toBe(true);
    expect(
      orderBlocksFirstCoupon(
        { status: 'canceled', payment_status: 'cod_captured' },
        false
      )
    ).toBe(true);
  });
});

describe('customerMayUseFirstOrderCoupon', () => {
  const db = (
    orders: Record<string, unknown>[],
    customer = { email: 'A@B.C', status: 1 }
  ) => ({
    query: async (sql: string) => {
      if (sql.includes('FROM "customer"')) {
        return { rows: customer ? [customer] : [] };
      }
      if (sql.includes('fabric_customer_email')) {
        return { rows: [] };
      }
      return { rows: orders };
    }
  });

  it('requires a logged-in active customer', async () => {
    expect(await customerMayUseFirstOrderCoupon(null, db([]))).toBe(false);
    expect(
      await customerMayUseFirstOrderCoupon(
        4,
        db([], { email: 'a@b.c', status: 0 })
      )
    ).toBe(false);
  });

  it('allows a customer with no blocking orders', async () => {
    expect(await customerMayUseFirstOrderCoupon(4, db([]))).toBe(true);
    expect(
      await customerMayUseFirstOrderCoupon(
        4,
        db([
          {
            status: 'canceled',
            payment_status: 'canceled',
            paid_transaction: false
          }
        ])
      )
    ).toBe(true);
  });

  it('blocks a customer who already has an order', async () => {
    expect(
      await customerMayUseFirstOrderCoupon(
        4,
        db([
          {
            status: 'new',
            payment_status: 'pending',
            paid_transaction: false
          }
        ])
      )
    ).toBe(false);
  });

  it('normalizes email before matching earlier guest orders', () => {
    expect(normalizeEmail('  Asha@Example.COM ')).toBe('asha@example.com');
  });

  it('treats a captured payment flag as paid', () => {
    expect(isPaidTransaction(true)).toBe(true);
    expect(isPaidTransaction('t')).toBe(true);
    expect(isPaidTransaction(false)).toBe(false);
  });

  it('blocks a customer whose previous email already ordered', async () => {
    const db = {
      query: async (sql: string, params?: unknown[]) => {
        if (sql.includes('FROM "customer"')) {
          return { rows: [{ email: 'new@example.com', status: 1 }] };
        }
        if (sql.includes('fabric_customer_email')) {
          return { rows: [{ email: 'old@example.com' }] };
        }
        const emails = (params?.[1] as string[]) ?? [];
        if (emails.includes('old@example.com')) {
          return {
            rows: [
              {
                status: 'new',
                payment_status: 'pending',
                paid_transaction: false
              }
            ]
          };
        }
        return { rows: [] };
      }
    };
    expect(await customerMayUseFirstOrderCoupon(4, db)).toBe(false);
  });
});
