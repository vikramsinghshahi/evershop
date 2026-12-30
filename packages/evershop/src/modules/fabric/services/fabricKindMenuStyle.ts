import {
  FABRIC_KINDS,
  normalizeFabricKind,
  type FabricKind
} from './fabricKind.js';

const SWATCHES: Record<FabricKind, string> = {
  Cotton: '#e3d5bd',
  Viscose: '#c98f6b',
  Bamboo: '#8fa67a',
  Modal: '#b48aa6',
  Tencel: '#6f9aa6',
  Polyester: '#8d93b8'
};

const GREEN = 'var(--header, #183c32)';
const INK = 'var(--popover-foreground, #111e2d)';
const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m9 6 6 6-6 6'/%3E%3C/svg%3E\")";

function kindSelector(kind: FabricKind): string {
  return `[href*="fabrics?"]:is([href$="kind=${kind}"],[href*="kind=${kind}&"])`;
}

const ANY_KIND = `:is(${FABRIC_KINDS.map(kindSelector).join(',')})`;
const LINK = `.evershop-basic-menu__sub-link${ANY_KIND}`;
const LIST = `.evershop-basic-menu__subs:has(${LINK})`;
const CONTENT = `[data-slot="navigation-menu-content"]:has(${LINK})`;
// The popup and its viewport carry no stable class, so reach them from the content.
const POPUP = `.bg-popover:has(> div > [data-slot="navigation-menu-content"] ${LINK})`;
const ROW = `${LIST} .evershop-basic-menu__sub-link`;
const MOBILE = `.header .evershop-basic-menu__mobile-subs:has(a${ANY_KIND})`;

const swatch = `content:"";flex:none;width:14px;height:14px;border-radius:5px;background-color:var(--fabric-swatch,#d6cfc4);background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.35) 0 1.5px,transparent 1.5px 4px),repeating-linear-gradient(-45deg,rgba(0,0,0,.08) 0 1.5px,transparent 1.5px 4px);box-shadow:inset 0 0 0 1px rgba(17,30,45,.12);`;

/** Styles that apply only to a header dropdown holding fabric kind links. */
export const FABRIC_KIND_MENU_CSS = [
  ...FABRIC_KINDS.map(
    (kind) => `a${kindSelector(kind)}{--fabric-swatch:${SWATCHES[kind]};}`
  ),
  `${POPUP}{border-radius:14px;background:#fffdfa;box-shadow:0 0 0 1px rgba(24,60,50,.08),0 2px 6px rgba(24,60,50,.06),0 16px 36px -12px rgba(24,60,50,.32);transition-duration:180ms;}`,
  `${POPUP} > div{border-radius:inherit;}`,
  `${POPUP}[data-starting-style],${POPUP}[data-ending-style]{scale:.97;translate:0 -4px;}`,
  `${CONTENT}{padding:0;width:max-content;}`,
  `${LIST}{min-width:148px;max-width:240px;gap:1px;padding:5px;margin:0;}`,
  `${ROW}{gap:10px;padding:7px 9px;border-radius:9px;font-size:13.5px;line-height:18px;font-weight:500;color:${INK};background:transparent;transition:background-color 150ms ease,color 150ms ease;}`,
  `${ROW}::before{${swatch}transition:transform 180ms ease;}`,
  `${ROW}::after{content:"";flex:none;width:12px;height:12px;margin-left:auto;background:currentColor;-webkit-mask:${CHEVRON} center/contain no-repeat;mask:${CHEVRON} center/contain no-repeat;opacity:0;transform:translateX(-4px);transition:opacity 150ms ease,transform 180ms ease;}`,
  `${ROW}:hover,${ROW}:focus-visible{background:color-mix(in srgb,${GREEN} 8%,transparent);color:${GREEN};}`,
  `${ROW}:focus-visible{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,${GREEN} 55%,transparent);}`,
  `${ROW}:is(:hover,:focus-visible)::before{transform:scale(1.12);}`,
  `${ROW}:is(:hover,:focus-visible)::after{opacity:.7;transform:none;}`,
  `${MOBILE}{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:2px 6px 8px;padding:0;border:0;}`,
  `${MOBILE} .evershop-basic-menu__mobile-sub-link{display:flex;align-items:center;gap:7px;padding:8px;border-radius:9px;font-size:13px;font-weight:500;color:${INK};background:color-mix(in srgb,${GREEN} 5%,transparent);}`,
  `${MOBILE} .evershop-basic-menu__mobile-sub-link::before{${swatch}width:12px;height:12px;border-radius:4px;}`,
  `@media (prefers-reduced-motion:reduce){${POPUP},${ROW},${ROW}::before,${ROW}::after{transition:none;}}`
].join('\n');

/** The kind selected on the fabric listing at this address, if any. */
export function activeFabricKind(href: string): FabricKind | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!url.pathname.replace(/\/$/, '').endsWith('/fabrics')) {
    return null;
  }
  const values = url.searchParams.getAll('kind');
  return values.length === 1 ? normalizeFabricKind(values[0]) : null;
}

export function activeFabricKindCss(kind: FabricKind | null): string {
  if (!kind) {
    return '';
  }
  const row = `${LIST} .evershop-basic-menu__sub-link${kindSelector(kind)}`;
  const chip = `${MOBILE} .evershop-basic-menu__mobile-sub-link${kindSelector(
    kind
  )}`;
  return `${row},${chip}{background:${GREEN};color:var(--header-foreground,#fff);}${row}::after{opacity:.9;transform:none;}`;
}
