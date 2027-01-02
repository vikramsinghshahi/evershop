import type { PoolClient } from 'pg';

/**
 * Creates the first-order 20% coupon when the code is still free.
 * An existing coupon with the same code is left unchanged.
 */
export default async (connection: PoolClient) => {
  await connection.query(
    `INSERT INTO "coupon" (
       "status", "description", "discount_amount", "free_shipping",
       "discount_type", "coupon", "user_condition"
     )
     SELECT TRUE,
            '20% off your first order. Log in to use this coupon.',
            20,
            FALSE,
            'percentage_discount_to_entire_order',
            'FIRST20',
            '{"first_order": true, "emails": [], "groups": []}'::jsonb
      WHERE NOT EXISTS (
        SELECT 1 FROM "coupon" WHERE "coupon" = 'FIRST20'
      )`
  );
};
