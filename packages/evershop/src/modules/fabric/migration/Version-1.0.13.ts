import { execute } from '@evershop/postgres-query-builder';
import type { PoolClient } from 'pg';

/**
 * Records an event when an order's payment moves into a failed state, so the
 * store can be alerted. Repeated failures on the same order leave the status
 * unchanged and record nothing more. An error here never blocks the update.
 */
export default async (connection: PoolClient) => {
  await execute(
    connection,
    `CREATE OR REPLACE FUNCTION store_alert_payment_failed() RETURNS TRIGGER AS $$
    BEGIN
      BEGIN
        INSERT INTO "event" ("name", "data") VALUES (
          'store_alert_payment_failed',
          json_build_object(
            'order_id', NEW."order_id",
            'payment_status', NEW."payment_status",
            'failed_at', NOW()
          )
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'store_alert_payment_failed: %', SQLERRM;
      END;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;`
  );
  await execute(
    connection,
    `DROP TRIGGER IF EXISTS "STORE_ALERT_PAYMENT_FAILED" ON "order"`
  );
  await execute(
    connection,
    `CREATE TRIGGER "STORE_ALERT_PAYMENT_FAILED"
    AFTER UPDATE OF "payment_status" ON "order"
    FOR EACH ROW
    WHEN (
      NEW."payment_status" IN ('razorpay_failed', 'paypal_failed')
      AND OLD."payment_status" IS DISTINCT FROM NEW."payment_status"
    )
    EXECUTE PROCEDURE store_alert_payment_failed();`
  );
};
