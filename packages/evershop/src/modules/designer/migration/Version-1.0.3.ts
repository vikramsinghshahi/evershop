import { execute } from '@evershop/postgres-query-builder';
import type { PoolClient } from 'pg';

/**
 * Records events for store alerts: a new designer application, a design
 * submitted for review, and changed payout details. Payout details enter the
 * event queue masked. An error here never blocks the designer's change.
 */
export default async (connection: PoolClient) => {
  await execute(
    connection,
    `CREATE OR REPLACE FUNCTION store_alert_designer_applied() RETURNS TRIGGER AS $$
    BEGIN
      BEGIN
        INSERT INTO "event" ("name", "data") VALUES (
          'store_alert_designer_applied',
          json_build_object('designer_profile_id', NEW."designer_profile_id")
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'store_alert_designer_applied: %', SQLERRM;
      END;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;`
  );
  await execute(
    connection,
    `DROP TRIGGER IF EXISTS "STORE_ALERT_DESIGNER_APPLIED" ON "designer_profile"`
  );
  await execute(
    connection,
    `CREATE TRIGGER "STORE_ALERT_DESIGNER_APPLIED"
    AFTER INSERT ON "designer_profile"
    FOR EACH ROW
    WHEN (NEW."status" = 'pending' AND NEW."customer_id" IS NOT NULL)
    EXECUTE PROCEDURE store_alert_designer_applied();`
  );

  await execute(
    connection,
    `CREATE OR REPLACE FUNCTION store_alert_payout_changed() RETURNS TRIGGER AS $$
    DECLARE
      paypal_email text;
      account_number text;
    BEGIN
      BEGIN
        paypal_email := NEW."payout_paypal_email";
        account_number := NEW."payout_bank" ->> 'accountNumber';
        INSERT INTO "event" ("name", "data") VALUES (
          'store_alert_payout_changed',
          json_build_object(
            'designer_profile_id', NEW."designer_profile_id",
            'previous_method', OLD."payout_method",
            'payout_method', NEW."payout_method",
            'paypal_email_masked', CASE
              WHEN NEW."payout_method" = 'paypal' AND strpos(paypal_email, '@') > 1
              THEN left(paypal_email, 1) || '***' || substr(paypal_email, strpos(paypal_email, '@'))
            END,
            'bank_name', CASE
              WHEN NEW."payout_method" = 'bank' THEN NEW."payout_bank" ->> 'bankName'
            END,
            'account_last4', CASE
              WHEN NEW."payout_method" = 'bank' AND length(account_number) > 4
              THEN right(account_number, 4)
            END,
            'changed_at', NOW()
          )
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'store_alert_payout_changed: %', SQLERRM;
      END;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;`
  );
  await execute(
    connection,
    `DROP TRIGGER IF EXISTS "STORE_ALERT_PAYOUT_CHANGED" ON "designer_profile"`
  );
  await execute(
    connection,
    `CREATE TRIGGER "STORE_ALERT_PAYOUT_CHANGED"
    AFTER UPDATE OF "payout_method", "payout_paypal_email", "payout_bank" ON "designer_profile"
    FOR EACH ROW
    WHEN (
      OLD."payout_method" IS DISTINCT FROM NEW."payout_method"
      OR OLD."payout_paypal_email" IS DISTINCT FROM NEW."payout_paypal_email"
      OR OLD."payout_bank" IS DISTINCT FROM NEW."payout_bank"
    )
    EXECUTE PROCEDURE store_alert_payout_changed();`
  );

  await execute(
    connection,
    `CREATE OR REPLACE FUNCTION store_alert_design_submitted() RETURNS TRIGGER AS $$
    BEGIN
      BEGIN
        INSERT INTO "event" ("name", "data") VALUES (
          'store_alert_design_submitted',
          json_build_object(
            'designer_design_id', NEW."designer_design_id",
            'previous_status', OLD."status",
            'resubmitted', OLD."submitted_at" IS NOT NULL OR OLD."status" <> 'draft',
            'previous_note', CASE WHEN OLD."status" = 'rejected' THEN OLD."review_note" END
          )
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'store_alert_design_submitted: %', SQLERRM;
      END;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;`
  );
  await execute(
    connection,
    `DROP TRIGGER IF EXISTS "STORE_ALERT_DESIGN_SUBMITTED" ON "designer_design"`
  );
  await execute(
    connection,
    `CREATE TRIGGER "STORE_ALERT_DESIGN_SUBMITTED"
    AFTER UPDATE OF "status" ON "designer_design"
    FOR EACH ROW
    WHEN (NEW."status" = 'pending' AND OLD."status" IS DISTINCT FROM 'pending')
    EXECUTE PROCEDURE store_alert_design_submitted();`
  );
};
