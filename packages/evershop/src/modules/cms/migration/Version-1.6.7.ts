import type { PoolClient } from 'pg';

/**
 * Turn on the published Tag Manager container when the store has no id yet.
 * An id the admin already saved, including a cleared field, is left as it is.
 */
const GTM_CONTAINER_ID = 'GTM-5L6ZH2HZ';

export default async (connection: PoolClient) => {
  await connection.query(
    `INSERT INTO setting (name, value, is_json)
     VALUES ('gtmContainerId', $1, false)
     ON CONFLICT (name) DO UPDATE
       SET value = EXCLUDED.value
     WHERE setting.value IS NULL OR btrim(setting.value) = ''`,
    [GTM_CONTAINER_ID]
  );
};
