import { Button } from '@components/common/ui/Button.js';
import { useCustomer } from '@components/frontStore/customer/CustomerContext.js';
import { _ } from '@evershop/evershop/lib/locale/translate/_';
import React from 'react';
import {
  latestPaypalHold,
  paypalHolds
} from '../../../services/latestPaypalHold.js';

interface PendingPaypalNoticeProps {
  resumePaypalApi: string;
  restorePaypalCartApi: string;
}

/**
 * Shown on an empty cart when checkout already turned the items into an
 * unpaid PayPal order. The cart itself no longer has those lines.
 */
export default function PendingPaypalNotice({
  resumePaypalApi,
  restorePaypalCartApi
}: PendingPaypalNoticeProps) {
  const { customer } = useCustomer();
  const holds = paypalHolds(customer?.orders);
  const hold = latestPaypalHold(customer?.orders);
  const [busy, setBusy] = React.useState<'resume' | 'restore' | null>(null);
  const [message, setMessage] = React.useState('');

  if (!hold) {
    return null;
  }

  const waiting = hold.paymentStatus?.code === 'pending';
  const items = hold.items ?? [];

  const post = async (url: string, action: 'resume' | 'restore') => {
    setBusy(action);
    setMessage('');
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: hold.uuid })
      });
      const body = (await response.json()) as {
        data?: { approveUrl?: string; returnUrl?: string };
        error?: { message?: string };
      };
      if (!response.ok || body.error) {
        setMessage(body.error?.message || _('The cart could not be updated.'));
        setBusy(null);
        return;
      }
      if (action === 'restore') {
        window.location.reload();
        return;
      }
      const nextUrl = body.data?.approveUrl || body.data?.returnUrl;
      if (!nextUrl) {
        setMessage(_('PayPal did not return a payment page.'));
        setBusy(null);
        return;
      }
      window.location.href = nextUrl;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : _('The cart could not be updated.'));
      setBusy(null);
    }
  };

  return (
    <section className="mx-auto mb-10 max-w-xl rounded-lg border border-border p-6 text-left">
      <h2 className="text-xl font-semibold">
        {waiting
          ? _('Payment waiting at PayPal')
          : _('PayPal did not take this payment')}
      </h2>
      <p className="mt-3 text-sm leading-6">
        {_('Order #${orderNumber} is in My Orders. These items left the cart when checkout started.', {
          orderNumber: hold.orderNumber
        })}
      </p>
      {items.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm leading-6">
          {items.map((item) => (
            <li key={item.uuid || `${item.productName}-${item.qty}`}>
              {item.productName} × {item.qty}
            </li>
          ))}
        </ul>
      )}
      {hold.grandTotal?.text && (
        <p className="mt-2 text-sm font-medium">{hold.grandTotal.text}</p>
      )}
      {holds.length > 1 && (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {_('Earlier PayPal attempts are also unpaid in My Orders. Putting the items back cancels all of them.')}
        </p>
      )}
      {waiting ? (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {_('Finish the payment at PayPal and this order is marked paid. Cancel on the PayPal page and the items come back to this cart. Close PayPal without paying and the order stays unpaid in My Orders. After 6 hours the shop cancels that unpaid order and releases the stock. The items do not come back on their own.')}
        </p>
      ) : (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {_('The order stays in My Orders. Put the items back in the cart to choose another way to pay.')}
        </p>
      )}
      {message && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {message}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <a
          href={`/account/orders/${hold.uuid}`}
          className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm"
        >
          {_('View order')}
        </a>
        {waiting && (
          <Button
            type="button"
            disabled={busy !== null}
            onClick={() => post(resumePaypalApi, 'resume')}
          >
            {busy === 'resume' ? _('Opening PayPal...') : _('Continue at PayPal')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null}
          onClick={() => post(restorePaypalCartApi, 'restore')}
        >
          {busy === 'restore'
            ? _('Returning items...')
            : _('Put items back in the cart')}
        </Button>
      </div>
    </section>
  );
}

export const layout = {
  areaId: 'shoppingCartEmptyNotice',
  sortOrder: 10
};

export const query = `
  query Query {
    resumePaypalApi: url(routeId: "paypalResumeOrder")
    restorePaypalCartApi: url(routeId: "paypalRestoreCart")
  }
`;
