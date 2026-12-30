import {
  layoutLabel,
  type FabricLayoutId
} from '../../fabric/services/designCatalog.js';
import {
  blocks,
  eventId,
  fields,
  formatDateTime,
  oneLine,
  text,
  type StoreAlert,
  type StoreAlertContext
} from '../../fabric/services/storeAlerts/storeAlert.js';
import { designerStatusLabel, maskAccount } from './designerRules.js';

type Row = Record<string, any>;
export type DesignerAlertQuery = (
  sql: string,
  params: unknown[]
) => Promise<Row[]>;

const DESIGNERS_PATH = '/admin/designers';

/** Payout columns are left out on purpose. */
async function loadDesigner(
  query: DesignerAlertQuery,
  event: Row | null | undefined
): Promise<Row | null> {
  const id = eventId(event?.designer_profile_id);
  if (!id) {
    return null;
  }
  const [row] = await query(
    `SELECT p."display_name", p."studio_name", p."slug", p."bio", p."status",
            p."created_at", c."email", c."full_name",
            EXISTS (SELECT 1 FROM "designer_wallet_entry" e
                     WHERE e."designer_profile_id" = p."designer_profile_id") AS has_earnings
       FROM "designer_profile" p
       LEFT JOIN "customer" c ON c."customer_id" = p."customer_id"
      WHERE p."designer_profile_id" = $1`,
    [id]
  );
  return row ?? null;
}

export async function buildDesignerAppliedAlert(
  event: Row | null | undefined,
  context: StoreAlertContext,
  query: DesignerAlertQuery
): Promise<StoreAlert | null> {
  const designer = await loadDesigner(query, event);
  if (!designer) {
    return null;
  }
  const name = oneLine(designer.display_name) || 'A designer';
  const email = text(designer.email);
  const accountName = oneLine(designer.full_name);
  return {
    subject: `New designer application: ${name}`,
    heading: 'New designer applied',
    intro: `${name} applied to sell designs on your store. Verify the account before approving their designs.`,
    fields: fields([
      ['Designer', name],
      ['Studio', designer.studio_name],
      ['Account name', accountName !== name ? accountName : ''],
      ['Email', email],
      ['Profile address', designer.slug],
      ['Applied', formatDateTime(designer.created_at, context)]
    ]),
    blocks: blocks([['About', designer.bio]]),
    action: { path: DESIGNERS_PATH, label: 'Review designer' },
    replyTo: email,
    replyName: name
  };
}

const PREVIOUS_STATUS: Record<string, string> = {
  rejected: 'Resubmitted after changes were requested',
  withdrawn: 'Resubmitted after being withdrawn'
};

export async function buildDesignSubmittedAlert(
  event: Row | null | undefined,
  context: StoreAlertContext,
  query: DesignerAlertQuery
): Promise<StoreAlert | null> {
  const id = eventId(event?.designer_design_id);
  if (!id) {
    return null;
  }
  const [design] = await query(
    `SELECT d."name", d."description", d."category", d."repeat_type",
            d."width_px", d."height_px", d."dpi", d."submitted_at",
            p."display_name", p."studio_name", p."status" AS designer_status,
            c."email"
       FROM "designer_design" d
       JOIN "designer_profile" p ON p."designer_profile_id" = d."designer_profile_id"
       LEFT JOIN "customer" c ON c."customer_id" = p."customer_id"
      WHERE d."designer_design_id" = $1`,
    [id]
  );
  if (!design) {
    return null;
  }
  const title = oneLine(design.name) || 'Untitled design';
  const designer = oneLine(design.display_name) || 'A designer';
  const previous = text(event?.previous_status);
  const again = PREVIOUS_STATUS[previous];
  const resubmitted = Boolean(again) || event?.resubmitted === true;
  const width = Number(design.width_px);
  const height = Number(design.height_px);
  const repeat = text(design.repeat_type);

  return {
    subject: `${
      resubmitted ? 'Design resubmitted' : 'New design'
    } for review: ${title}`,
    heading: resubmitted
      ? 'Design resubmitted for review'
      : 'New design for review',
    intro: `${designer} ${
      resubmitted ? 'resubmitted' : 'submitted'
    } "${title}" for review.`,
    fields: fields([
      ['Design', title],
      ['Submission', again || (resubmitted ? 'Resubmitted' : 'New submission')],
      ['Designer', designer],
      ['Studio', design.studio_name],
      ['Designer status', designerStatusLabel(text(design.designer_status))],
      ['Email', design.email],
      ['Category', design.category],
      ['Repeat', repeat ? layoutLabel(repeat as FabricLayoutId) : ''],
      [
        'Size',
        width > 0 && height > 0
          ? `${width} × ${height} px${design.dpi ? `, ${design.dpi} DPI` : ''}`
          : ''
      ],
      ['Submitted', formatDateTime(design.submitted_at, context)]
    ]),
    blocks: blocks([
      ['Description', design.description],
      ['Your earlier note', previous === 'rejected' ? event?.previous_note : '']
    ]),
    action: { path: '/admin/designs/review', label: 'Review design' },
    replyTo: text(design.email),
    replyName: designer
  };
}

function methodLabel(method: unknown): string {
  if (method === 'paypal') {
    return 'PayPal';
  }
  return method === 'bank' ? 'Bank transfer' : '';
}

/** Keeps the first letter and the domain: `a•••@example.com`. */
export function maskEmail(value: unknown): string {
  const email = text(value);
  const at = email.lastIndexOf('@');
  return at > 0 ? `${email[0]}•••${email.slice(at)}` : '';
}

/**
 * The trigger snapshots the new payout details already masked, so the event
 * queue never holds them in full. Masking again here keeps that true even if
 * a payload arrives unmasked.
 */
export async function buildPayoutChangedAlert(
  event: Row | null | undefined,
  context: StoreAlertContext,
  query: DesignerAlertQuery
): Promise<StoreAlert | null> {
  const designer = await loadDesigner(query, event);
  if (!designer || !event) {
    return null;
  }
  const name = oneLine(designer.display_name) || 'A designer';
  const method = methodLabel(event.payout_method);
  const previous = methodLabel(event.previous_method);
  const added = !previous;
  const bank = event.payout_method === 'bank';
  const paypal = event.payout_method === 'paypal';
  const last4 = text(event.account_last4).slice(-4);

  return {
    subject: `Payout details ${added ? 'added' : 'changed'}: ${name}`,
    heading: added ? 'Payout details added' : 'Payout details changed',
    intro: added
      ? `${name} added payout details to their designer account.`
      : `${name} changed their payout details. Check them before you send the next payout.`,
    fields: fields([
      ['Designer', name],
      ['Studio', designer.studio_name],
      ['Email', designer.email],
      ['Previous method', previous],
      ['New method', method || 'Removed'],
      ['PayPal account', paypal ? maskEmail(event.paypal_email_masked) : ''],
      ['Bank', bank ? oneLine(event.bank_name, 120) : ''],
      ['Account number', bank && last4 ? maskAccount(last4) : ''],
      [added ? 'Added' : 'Changed', formatDateTime(event.changed_at, context)]
    ]),
    // The payouts page only lists designers who have earnings.
    action: designer.has_earnings
      ? { path: '/admin/designers/payouts', label: 'Open designer payouts' }
      : { path: DESIGNERS_PATH, label: 'Open designers' },
    replyTo: text(designer.email),
    replyName: name
  };
}
