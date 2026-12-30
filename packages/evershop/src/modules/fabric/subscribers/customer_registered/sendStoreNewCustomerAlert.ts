import { sendStoreAlert } from '../../services/storeAlerts/sendStoreAlert.js';
import { buildNewCustomerAlert } from '../../services/storeAlerts/shopAlerts.js';

export default async function sendStoreNewCustomerAlert(
  data: Record<string, unknown>
): Promise<void> {
  await sendStoreAlert('store_new_customer', (context) =>
    buildNewCustomerAlert(data, context)
  );
}
