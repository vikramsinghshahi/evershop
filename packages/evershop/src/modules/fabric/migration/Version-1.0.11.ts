import { execute } from '@evershop/postgres-query-builder';
import type { PoolClient } from 'pg';
import { DEFAULT_PRINT_FEE } from '../services/printFee.js';

/**
 * The store default printing fee applies to every fabric whose own fee is
 * blank. Cloths that still carry the old starting fee of 5 are cleared so
 * they follow that store default. A fee an admin already changed is kept.
 * Cart and order lines keep the fee snapshotted when they were saved.
 */
export default async (connection: PoolClient) => {
  await execute(
    connection,
    `INSERT INTO "setting" ("name", "value", "is_json")
     VALUES
       ('defaultPrintFee', '${DEFAULT_PRINT_FEE}', FALSE)
     ON CONFLICT ("name") DO NOTHING`
  );
  await execute(
    connection,
    `UPDATE "product"
     SET "print_fee" = NULL
     WHERE "sku" ILIKE 'FABRIC-%'
       AND "print_fee" = ${DEFAULT_PRINT_FEE}`
  );
};
