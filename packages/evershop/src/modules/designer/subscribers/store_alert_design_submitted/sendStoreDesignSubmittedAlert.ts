import { sendStoreAlert } from '../../../fabric/services/storeAlerts/sendStoreAlert.js';
import { rows } from '../../services/db.js';
import { buildDesignSubmittedAlert } from '../../services/storeAlerts.js';

export default async function sendStoreDesignSubmittedAlert(
  data: Record<string, unknown>
): Promise<void> {
  await sendStoreAlert('store_design_submitted', (context) =>
    buildDesignSubmittedAlert(data, context, (sql, params) => rows(sql, params))
  );
}
