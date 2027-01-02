import type { PoolClient } from 'pg';

/**
 * Coupon validators read condition.required_products. A null condition
 * makes FIRST20 fail validation, so the first-order coupon stores an
 * empty condition object.
 */
export default async (connection: PoolClient) => {
  await connection.query(
    `UPDATE "coupon"
        SET "condition" = '{}'::jsonb
      WHERE "coupon" = 'FIRST20'
        AND "condition" IS NULL
        AND ("user_condition"->>'first_order') = 'true'`
  );
};
