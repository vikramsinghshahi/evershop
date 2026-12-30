import { sendStoreAlert } from '../../../fabric/services/storeAlerts/sendStoreAlert.js';
import { rows } from '../../services/db.js';
import { buildDesignerAppliedAlert } from '../../services/storeAlerts.js';

export default async function sendStoreDesignerAppliedAlert(
  data: Record<string, unknown>
): Promise<void> {
  await sendStoreAlert('store_designer_applied', (context) =>
    buildDesignerAppliedAlert(data, context, (sql, params) => rows(sql, params))
  );
}
