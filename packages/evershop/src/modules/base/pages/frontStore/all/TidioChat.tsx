import React from 'react';
import {
  parseTidioPublicKey,
  tidioScriptSrc
} from '../../../../setting/services/tidioChat.js';

interface TidioChatProps {
  setting?: {
    tidioPublicKey?: string | null;
  } | null;
}

type TidioWindow = Window & { __evershopTidioLoaded?: string };

/**
 * Loads the Tidio chat widget when a public key is saved. The key is the only
 * value interpolated into the script address. An empty or invalid key loads
 * nothing. Greeting, agents, and channels are configured in Tidio, not here.
 *
 * The effect runs from the `body` area so it fires in production. Head-area
 * components are not hydrated there.
 */
export default function TidioChat({ setting }: TidioChatProps) {
  const key = parseTidioPublicKey(setting?.tidioPublicKey);
  const src = tidioScriptSrc(key);

  React.useEffect(() => {
    if (!key || !src || typeof document === 'undefined') return;
    const w = window as TidioWindow;
    if (w.__evershopTidioLoaded === key) return;
    if (document.querySelector('script[src*="code.tidio.co/"]')) {
      w.__evershopTidioLoaded = key;
      return;
    }
    w.__evershopTidioLoaded = key;
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    document.body.appendChild(script);
  }, [key, src]);

  return null;
}

export const layout = {
  areaId: 'body',
  sortOrder: 31
};

export const query = `
  query Query {
    setting {
      tidioPublicKey
    }
  }
`;
