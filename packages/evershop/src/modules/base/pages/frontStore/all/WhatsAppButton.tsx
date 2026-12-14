import { _ } from '@evershop/evershop/lib/locale/translate/_';
import React from 'react';
import { parseTidioPublicKey } from '../../../../setting/services/tidioChat.js';
import { storeWhatsappHref } from '../../../../setting/services/storeWhatsapp.js';

interface WhatsAppButtonProps {
  setting?: {
    storeWhatsapp?: string | null;
    tidioPublicKey?: string | null;
  } | null;
}

/**
 * Fixed control on the right of every storefront page. The address is only
 * the shop's wa.me link, opened in a new window. No number, no icon.
 */
export default function WhatsAppButton({ setting }: WhatsAppButtonProps) {
  const href = storeWhatsappHref(setting?.storeWhatsapp);
  if (!href) return null;
  const aboveTidio = Boolean(parseTidioPublicKey(setting?.tidioPublicKey));

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={_('Chat on WhatsApp')}
      className={`fixed z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-colors hover:bg-[#1ebe5d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#128C7E] print:hidden right-[max(1rem,env(safe-area-inset-right))] ${
        aboveTidio
          ? 'bottom-[max(6.75rem,calc(env(safe-area-inset-bottom)+5.75rem))]'
          : 'bottom-[max(1.5rem,env(safe-area-inset-bottom))]'
      }`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-8 w-8 fill-current">
        <path d="M20.5 3.5A11 11 0 0 0 2.1 16.8L1 22.3l5.6-1.1A11 11 0 0 0 12 23a11 11 0 0 0 8.5-19.5zM12 21a9 9 0 0 1-4.6-1.3l-.3-.2-3.4.7.7-3.3-.2-.3A9 9 0 1 1 12 21zm5-6.8c-.3-.1-1.6-.8-1.8-.9s-.4-.1-.6.1-.7.9-.9 1.1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.4.2-.4a.5.5 0 0 0 0-.5c-.1-.1-.6-1.5-.8-2s-.4-.5-.6-.5h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4.1 5.4 5.4 0 0 0 1.5.6 2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3z" />
      </svg>
    </a>
  );
}

export const layout = {
  areaId: 'body',
  sortOrder: 30
};

export const query = `
  query Query {
    setting {
      storeWhatsapp
      tidioPublicKey
    }
  }
`;
