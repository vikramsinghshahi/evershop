import type { PoolClient } from 'pg';
import { CmsUrn } from '../../../lib/urn/index.js';
import {
  addFabricKindMenuDraft,
  addFabricKindMenuSettings,
  type FabricCatalog
} from '../services/fabricKindMenu.js';
import { FABRICS_PATH } from '../services/fabricPageLink.js';

/**
 * Add the fabric kinds as a dropdown under Fabrics in the header menu.
 * Safe to run again. Menus outside the header, other menu items, and the
 * footer are left as they are.
 */
export default async (connection: PoolClient) => {
  // The kind filter only appears on a listing whose path ends in /fabrics.
  const found = await connection.query<{ uuid: string; path: string }>(
    `SELECT entity_uuid::text AS uuid, request_path AS path
       FROM url_rewrite
      WHERE entity_type = 'category'
        AND (rtrim(request_path, '/') = $1 OR rtrim(request_path, '/') LIKE '%/' || ltrim($1, '/'))
      ORDER BY (rtrim(request_path, '/') = $1) DESC, length(request_path), request_path
      LIMIT 1`,
    [FABRICS_PATH]
  );
  if (!found.rows[0]) {
    return;
  }
  const catalog: FabricCatalog = {
    uuid: found.rows[0].uuid,
    path: found.rows[0].path.replace(/\/+$/, '')
  };

  const menus = await connection.query<{
    widget_instance_id: number;
    uuid: string;
    settings: unknown;
    in_header: boolean;
  }>(
    `SELECT wi.widget_instance_id, wi.uuid::text AS uuid, wi.settings,
            EXISTS (
              SELECT 1 FROM widget_placement p
               WHERE p.widget_instance_id = wi.widget_instance_id
                 AND p.area ILIKE 'header%'
            ) AS in_header
       FROM widget_instance wi
      WHERE wi.type = 'basic_menu'
      FOR UPDATE OF wi`
  );
  if (menus.rows.length === 0) {
    return;
  }

  const placement = new Map<string, boolean>();
  for (const row of menus.rows) {
    placement.set(CmsUrn.widgetInstance(row.uuid), row.in_header);
    const next = addFabricKindMenuSettings(
      row.settings,
      catalog,
      row.in_header
    );
    if (next) {
      await connection.query(
        `UPDATE widget_instance SET settings = $2::jsonb WHERE widget_instance_id = $1`,
        [row.widget_instance_id, JSON.stringify(next)]
      );
    }
  }

  // An unpublished page-builder draft holds its own copy of the menu and
  // would drop the dropdown when published. Its tables do not exist yet on
  // a fresh install.
  const drafts = await connection.query<{ ready: string | null }>(
    `SELECT to_regclass('changeset_operation')::text AS ready`
  );
  if (!drafts.rows[0]?.ready) {
    return;
  }
  const operations = await connection.query<{
    changeset_operation_id: number;
    entity_urn: string;
    old_payload: unknown;
    new_payload: unknown;
  }>(
    `SELECT op.changeset_operation_id, op.entity_urn, op.old_payload, op.new_payload
       FROM changeset_operation op
       JOIN changeset cs ON cs.changeset_id = op.changeset_id
      WHERE cs.published_at IS NULL AND op.entity_urn = ANY($1::text[])
      FOR UPDATE OF op`,
    [[...placement.keys()]]
  );
  for (const op of operations.rows) {
    const inHeader = placement.get(op.entity_urn) ?? false;
    const before = addFabricKindMenuDraft(op.old_payload, catalog, inHeader);
    const after = addFabricKindMenuDraft(op.new_payload, catalog, inHeader);
    if (before || after) {
      await connection.query(
        `UPDATE changeset_operation
            SET old_payload = COALESCE($2::jsonb, old_payload),
                new_payload = COALESCE($3::jsonb, new_payload)
          WHERE changeset_operation_id = $1`,
        [
          op.changeset_operation_id,
          before ? JSON.stringify(before) : null,
          after ? JSON.stringify(after) : null
        ]
      );
    }
  }
};
