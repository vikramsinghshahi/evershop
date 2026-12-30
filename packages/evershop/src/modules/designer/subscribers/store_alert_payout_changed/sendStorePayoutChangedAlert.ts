import { sendStoreAlert } from '../../../fabric/services/storeAlerts/sendStoreAlert.js';
import { rows } from '../../services/db.js';
import { buildPayoutChangedAlert } from '../../services/storeAlerts.js';

export default async function sendStorePayoutChangedAlert(
  data: Record<string, unknown>
): Promise<void> {
  await sendStoreAlert('store_payout_changed', (context) =>
    buildPayoutChangedAlert(data, context, (sql, params) => rows(sql, params))
  );
}
