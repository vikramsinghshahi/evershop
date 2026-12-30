import {
  sendStoreAlert,
  shopAlertSource
} from '../../services/storeAlerts/sendStoreAlert.js';
import { buildNewOrderAlert } from '../../services/storeAlerts/shopAlerts.js';

export default async function sendStoreNewOrderAlert(
  data: Record<string, unknown>
): Promise<void> {
  await sendStoreAlert('store_new_order', (context) =>
    buildNewOrderAlert(data, context, shopAlertSource)
  );
}
