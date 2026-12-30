import config from 'config';
import { formatAddressRow } from '../../../../lib/address/display.js';
import { error, warning } from '../../../../lib/log/logger.js';
import { sendEmail } from '../../../../lib/mail/emailHelper.js';
import { pool } from '../../../../lib/postgres/connection.js';
import { getBaseUrl } from '../../../../lib/util/getBaseUrl.js';
import {
  getStoreEmail,
  getStoreLanguage,
  getStoreTimezone
} from '../../../setting/services/setting.js';
import type { ShopAlertSource } from './shopAlerts.js';
import {
  deliverStoreAlert,
  type StoreAlert,
  type StoreAlertContext,
  type StoreAlertDeps,
  type StoreAlertKey,
  type StoreAlertResult
} from './storeAlert.js';

const deps: StoreAlertDeps = {
  // Read through node-config: these keys are outside the typed config surface.
  readConfig: (key) => {
    const path = `system.notification_emails.${key}`;
    return config.has(path) ? config.get(path) : undefined;
  },
  getStoreEmail,
  getContext: async () => ({
    locale: await getStoreLanguage(),
    timeZone: getStoreTimezone()
  }),
  getBaseUrl,
  send: (key, email) => sendEmail(key, email),
  warn: (message) => warning(message),
  logError: (message) => error(message)
};

export const shopAlertSource: ShopAlertSource = {
  query: async (sql, params) => (await pool.query(sql, params)).rows,
  formatAddress: (row, locale) => formatAddressRow(row, locale),
  wait: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    })
};

export function sendStoreAlert(
  key: StoreAlertKey,
  build: (context: StoreAlertContext) => Promise<StoreAlert | null>
): Promise<StoreAlertResult> {
  return deliverStoreAlert(key, build, deps);
}
