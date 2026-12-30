import React from 'react';
import type { FabricKind } from '../../../services/fabricKind.js';
import {
  activeFabricKind,
  activeFabricKindCss,
  FABRIC_KIND_MENU_CSS
} from '../../../services/fabricKindMenuStyle.js';

const EVENTS = ['pointerover', 'focusin', 'click', 'keydown'] as const;

/**
 * Styling for the fabric kind dropdown in the header. The listing filter
 * rewrites the address without an event, so the selected kind is read again
 * whenever someone reaches for the menu.
 */
export default function FabricKindMenuStyle(): React.ReactElement {
  const [active, setActive] = React.useState<FabricKind | null>(null);

  React.useEffect(() => {
    const sync = () => setActive(activeFabricKind(window.location.href));
    sync();
    EVENTS.forEach((name) =>
      document.addEventListener(name, sync, { capture: true, passive: true })
    );
    window.addEventListener('popstate', sync);
    return () => {
      EVENTS.forEach((name) =>
        document.removeEventListener(name, sync, { capture: true })
      );
      window.removeEventListener('popstate', sync);
    };
  }, []);

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `${FABRIC_KIND_MENU_CSS}\n${activeFabricKindCss(active)}`
      }}
    />
  );
}

// `head` components are not hydrated in production, so this lives in `body`.
export const layout = {
  areaId: 'body',
  sortOrder: 1
};
