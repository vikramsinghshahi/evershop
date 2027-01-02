import type { PoolClient } from 'pg';

/**
 * Keeps every email a customer has used, so a first-order coupon cannot be
 * reused after the account email is changed.
 */
export default async (connection: PoolClient) => {
  await connection.query(
    `CREATE TABLE IF NOT EXISTS "fabric_customer_email" (
       "fabric_customer_email_id" INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
       "customer_id" INT NOT NULL,
       "email" varchar NOT NULL,
       CONSTRAINT "FABRIC_CUSTOMER_EMAIL_UNIQUE" UNIQUE ("customer_id", "email")
     )`
  );
  await connection.query(
    `CREATE INDEX IF NOT EXISTS "FABRIC_CUSTOMER_EMAIL_CUSTOMER"
       ON "fabric_customer_email" ("customer_id")`
  );
};
