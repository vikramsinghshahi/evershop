import { describe, expect, it } from '@jest/globals';
import type { StoreAlert } from '../../../fabric/services/storeAlerts/storeAlert.js';
import {
  buildDesignerAppliedAlert,
  buildDesignSubmittedAlert,
  buildPayoutChangedAlert,
  maskEmail
} from '../../services/storeAlerts.js';

const context = { locale: 'en', timeZone: 'UTC' };
const returning =
  (...rows: Record<string, any>[]) =>
  async () =>
    rows;
const value = (built: StoreAlert | null, label: string) =>
  built?.fields.find((field) => field.label === label)?.value;

const designer = {
  display_name: 'Meera',
  studio_name: 'Indigo Studio',
  slug: 'meera',
  bio: 'Block prints',
  created_at: new Date('2026-12-30T10:00:00Z'),
  email: 'meera@example.com',
  full_name: 'Meera Shah',
  has_earnings: false
};

const design = {
  name: 'Lotus',
  description: null,
  category: 'Floral',
  repeat_type: 'tile',
  width_px: 1200,
  height_px: 800,
  dpi: 300,
  submitted_at: new Date('2026-12-30T10:00:00Z'),
  display_name: 'Meera',
  studio_name: null,
  designer_status: 'pending',
  email: 'meera@example.com'
};

describe('designer applied alert', () => {
  it('names the designer and links to the designers page', async () => {
    const built = await buildDesignerAppliedAlert(
      { designer_profile_id: 1 },
      context,
      returning(designer)
    );
    expect(built?.subject).toBe('New designer application: Meera');
    expect(value(built, 'Studio')).toBe('Indigo Studio');
    expect(value(built, 'Email')).toBe('meera@example.com');
    expect(built?.action.path).toBe('/admin/designers');
    expect(built?.replyTo).toBe('meera@example.com');
  });

  it('never reads payout or tax columns', async () => {
    let seen = '';
    await buildDesignerAppliedAlert(
      { designer_profile_id: 1 },
      context,
      async (sql) => {
        seen = sql;
        return [designer];
      }
    );
    expect(seen).not.toMatch(/payout|gstin|"pan"|\*/);
  });

  it('ignores missing designers and bad ids', async () => {
    expect(
      await buildDesignerAppliedAlert(
        { designer_profile_id: 1 },
        context,
        returning()
      )
    ).toBeNull();
    expect(
      await buildDesignerAppliedAlert({}, context, returning(designer))
    ).toBeNull();
  });
});

describe('design submitted alert', () => {
  const build = (event: Record<string, unknown>) =>
    buildDesignSubmittedAlert(
      { designer_design_id: 5, ...event },
      context,
      returning(design)
    );

  it('marks a first submission as new', async () => {
    const built = await build({ previous_status: 'draft', resubmitted: false });
    expect(built?.subject).toBe('New design for review: Lotus');
    expect(value(built, 'Submission')).toBe('New submission');
    expect(value(built, 'Size')).toBe('1200 × 800 px, 300 DPI');
    expect(value(built, 'Designer status')).toBe('Waiting for verification');
    expect(built?.action.path).toBe('/admin/designs/review');
  });

  it('marks a resubmission and repeats the earlier note', async () => {
    const built = await build({
      previous_status: 'rejected',
      resubmitted: true,
      previous_note: 'Fix the seam'
    });
    expect(built?.subject).toBe('Design resubmitted for review: Lotus');
    expect(value(built, 'Submission')).toContain('changes were requested');
    expect(built?.blocks).toEqual([
      { label: 'Your earlier note', lines: ['Fix the seam'] }
    ]);
    expect(
      value(await build({ previous_status: 'withdrawn' }), 'Submission')
    ).toContain('withdrawn');
  });
});

describe('payout changed alert', () => {
  it('shows only the last four digits of a bank account', async () => {
    const built = await buildPayoutChangedAlert(
      {
        designer_profile_id: 1,
        previous_method: 'paypal',
        payout_method: 'bank',
        bank_name: 'HDFC',
        account_last4: '123456789012',
        changed_at: '2026-12-30T10:00:00+00:00'
      },
      context,
      returning({ ...designer, has_earnings: true })
    );
    expect(built?.subject).toBe('Payout details changed: Meera');
    expect(value(built, 'Previous method')).toBe('PayPal');
    expect(value(built, 'New method')).toBe('Bank transfer');
    expect(value(built, 'Account number')).toBe('•••• 9012');
    expect(JSON.stringify(built)).not.toContain('12345678');
    expect(built?.action.path).toBe('/admin/designers/payouts');
    expect(built?.replyTo).toBe('meera@example.com');
  });

  it('masks a PayPal address and labels first-time details', async () => {
    const built = await buildPayoutChangedAlert(
      {
        designer_profile_id: 1,
        previous_method: null,
        payout_method: 'paypal',
        paypal_email_masked: 'p***@pay.test'
      },
      context,
      returning({ ...designer, email: null })
    );
    expect(built?.subject).toBe('Payout details added: Meera');
    expect(value(built, 'PayPal account')).toBe('p•••@pay.test');
    expect(built?.action.path).toBe('/admin/designers');
    expect(maskEmail('nobody')).toBe('');
  });
});
