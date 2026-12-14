import type { PoolClient } from 'pg';

/**
 * Turn on the published Tidio project when the store has no key yet.
 * A key the admin already saved, including a cleared field, is left as it is.
 */
const TIDIO_PUBLIC_KEY = 'lxge8erzltppjlnq2pragaip2sfqax30';

export default async (connection: PoolClient) => {
  await connection.query(
    `INSERT INTO setting (name, value, is_json)
     VALUES ('tidioPublicKey', $1, false)
     ON CONFLICT (name) DO UPDATE
       SET value = EXCLUDED.value
     WHERE setting.value IS NULL OR btrim(setting.value) = ''`,
    [TIDIO_PUBLIC_KEY]
  );
};
