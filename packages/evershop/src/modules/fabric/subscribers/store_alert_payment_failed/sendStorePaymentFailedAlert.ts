import {
  sendStoreAlert,
  shopAlertSource
} from '../../services/storeAlerts/sendStoreAlert.js';
import { buildPaymentFailedAlert } from '../../services/storeAlerts/shopAlerts.js';

export default async function sendStorePaymentFailedAlert(
  data: Record<string, unknown>
): Promise<void> {
  await sendStoreAlert('store_payment_failed', (context) =>
    buildPaymentFailedAlert(data, context, shopAlertSource)
  );
}
