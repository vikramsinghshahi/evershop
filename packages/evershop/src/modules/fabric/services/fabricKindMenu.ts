import { UrnService } from '../../../lib/urn/index.js';
import {
  applyFabricKindToUrl,
  FABRIC_KINDS,
  normalizeFabricKind,
  type FabricKind
} from './fabricKind.js';
import { FABRICS_PATH } from './fabricPageLink.js';

export interface FabricKindMenuNode {
  id?: string;
  uuid?: string;
  name?: string;
  url?: string | null;
  type?: string;
  newTab?: boolean;
  nofollow?: boolean;
  noReferrer?: boolean;
  children?: FabricKindMenuNode[] | string | null;
  [key: string]: unknown;
}

/** The category that serves the fabric listing. */
export interface FabricCatalog {
  path: string;
  uuid?: string | null;
}

const DEFAULT_CATALOG: FabricCatalog = { path: FABRICS_PATH, uuid: null };
const LOCAL_ORIGIN = 'http://store.invalid';
const ID_PREFIX = 'fabric-kind-menu-';
const LOCALE_PREFIX = /^\/[a-z]{2,3}(?:[-_][a-z0-9]{2,4})?$/i;

type JsonObject = Record<string, unknown>;

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(raw: unknown): unknown {
  if (typeof raw !== 'string') {
    return raw;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Keep a list or object in the encoding it was stored in. */
function encodeLike(raw: unknown, value: unknown): unknown {
  return typeof raw === 'string' ? JSON.stringify(value) : value;
}

function trimSlashes(path: string): string {
  return path.replace(/\/+$/, '');
}

function isFabricsName(name: unknown): boolean {
  return typeof name === 'string' && /^fabrics?$/i.test(name.trim());
}

/** The menu hides an item without a name, so it cannot hold the dropdown. */
function isVisible(node: unknown): node is FabricKindMenuNode {
  return (
    isRecord(node) && typeof node.name === 'string' && node.name.trim() !== ''
  );
}

type Link =
  | { kind: 'none' }
  | { kind: 'other' }
  | { kind: 'category'; uuid: string }
  | { kind: 'url'; url: URL; absolute: boolean };

/** Read a stored link the way the menu resolver does. */
function readLink(node: FabricKindMenuNode): Link {
  const raw = typeof node.url === 'string' ? node.url : '';
  if (raw && UrnService.isValid(raw)) {
    const { service, type, uuid } = UrnService.parse(raw);
    return service === 'catalog' && type === 'category'
      ? { kind: 'category', uuid: uuid.toLowerCase() }
      : { kind: 'other' };
  }
  if (node.uuid && typeof node.uuid === 'string') {
    if (node.type === 'category') {
      return { kind: 'category', uuid: node.uuid.toLowerCase() };
    }
    if (node.type === 'page' || node.type === 'product') {
      return { kind: 'other' };
    }
  }
  if (node.url != null && typeof node.url !== 'string') {
    return { kind: 'other' };
  }
  const text = raw.trim();
  if (!text || text === '#') {
    return { kind: 'none' };
  }
  const absolute = /^https?:\/\//i.test(text);
  // Only a root path or a full web address can name the listing. A bare
  // "fabrics" resolves against the current page.
  if (!absolute && (!text.startsWith('/') || /^\/[/\\]/.test(text))) {
    return { kind: 'other' };
  }
  try {
    return { kind: 'url', url: new URL(text, LOCAL_ORIGIN), absolute };
  } catch {
    return { kind: 'other' };
  }
}

function isCatalogPath(path: string, catalog: FabricCatalog): boolean {
  const target = trimSlashes(catalog.path);
  if (path === target) {
    return true;
  }
  if (
    catalog.uuid &&
    path.toLowerCase() === `/category/${catalog.uuid.toLowerCase()}`
  ) {
    return true;
  }
  return (
    path.endsWith(target) &&
    LOCALE_PREFIX.test(path.slice(0, path.length - target.length))
  );
}

function formatUrl(url: URL, absolute: boolean): string {
  return absolute ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
}

/**
 * The listing address a menu item opens, or null when it opens something
 * else. A full web address counts only on an item named Fabrics, because
 * the stored link alone does not say whether the host is this store.
 */
function catalogBase(
  node: FabricKindMenuNode,
  catalog: FabricCatalog
): { url: URL; absolute: boolean } | null {
  const link = readLink(node);
  if (link.kind === 'category') {
    return catalog.uuid && link.uuid === catalog.uuid.toLowerCase()
      ? { url: new URL(catalog.path, LOCAL_ORIGIN), absolute: false }
      : null;
  }
  if (link.kind !== 'url' || (link.absolute && !isFabricsName(node.name))) {
    return null;
  }
  const path = trimSlashes(link.url.pathname);
  if (!isCatalogPath(path, catalog)) {
    return null;
  }
  const url = new URL(link.url);
  url.pathname =
    catalog.uuid &&
    path.toLowerCase() === `/category/${catalog.uuid.toLowerCase()}`
      ? catalog.path
      : path;
  url.hash = '';
  return { url, absolute: link.absolute };
}

/** A Fabrics item that has no destination of its own yet. */
function isUnlinkedFabrics(node: FabricKindMenuNode): boolean {
  if (!isFabricsName(node.name)) {
    return false;
  }
  const link = readLink(node);
  if (link.kind === 'none') {
    return true;
  }
  return (
    link.kind === 'url' &&
    !link.absolute &&
    trimSlashes(link.url.pathname) === '' &&
    link.url.search === ''
  );
}

function hasKindParam(url: URL): boolean {
  return [...url.searchParams.keys()].some(
    (key) => key === 'kind' || key.startsWith('kind[')
  );
}

function findParent(
  menus: unknown[],
  catalog: FabricCatalog
): { index: number; url: URL; absolute: boolean } | null {
  const linked: {
    index: number;
    url: URL;
    absolute: boolean;
    named: boolean;
  }[] = [];
  let unlinked = -1;
  menus.forEach((node, index) => {
    if (!isVisible(node)) {
      return;
    }
    const base = catalogBase(node, catalog);
    // An item that already filters one kind is a shortcut, not the parent.
    if (base && !hasKindParam(base.url)) {
      linked.push({ index, ...base, named: isFabricsName(node.name) });
    } else if (!base && unlinked < 0 && isUnlinkedFabrics(node)) {
      unlinked = index;
    }
  });
  const chosen = linked.find((entry) => entry.named) ?? linked[0];
  if (chosen) {
    return { index: chosen.index, url: chosen.url, absolute: chosen.absolute };
  }
  return unlinked >= 0
    ? {
        index: unlinked,
        url: new URL(catalog.path, LOCAL_ORIGIN),
        absolute: false
      }
    : null;
}

/** The kind an existing sub-item already covers, by its link or its label. */
function coveredKinds(
  child: unknown,
  catalog: FabricCatalog,
  parent: { url: URL; absolute: boolean }
): FabricKind[] {
  if (!isVisible(child)) {
    return [];
  }
  const covered: FabricKind[] = [];
  const byName = normalizeFabricKind(child.name);
  if (byName) {
    covered.push(byName);
  }
  const link = readLink(child);
  if (
    link.kind === 'url' &&
    (!link.absolute ||
      (parent.absolute && link.url.origin === parent.url.origin)) &&
    isCatalogPath(trimSlashes(link.url.pathname), catalog)
  ) {
    const values = link.url.searchParams.getAll('kind');
    const operation = link.url.searchParams.get('kind[operation]');
    const byLink =
      values.length === 1
        ? normalizeFabricKind(values[0])
        : values.length === 0 && operation === 'eq'
        ? normalizeFabricKind(link.url.searchParams.get('kind[value]'))
        : null;
    if (byLink) {
      covered.push(byLink);
    }
  }
  return covered;
}

function collectIds(menus: unknown[]): Set<string> {
  const ids = new Set<string>();
  const visit = (nodes: unknown) => {
    const list = parseJson(nodes);
    if (!Array.isArray(list)) {
      return;
    }
    list.forEach((node) => {
      if (!isRecord(node)) {
        return;
      }
      if (node.id != null) {
        ids.add(String(node.id));
      }
      visit(node.children);
    });
  };
  visit(menus);
  return ids;
}

function uniqueId(kind: FabricKind, taken: Set<string>): string {
  const base = `${ID_PREFIX}${kind.toLowerCase()}`;
  let id = base;
  for (let n = 2; taken.has(id); n += 1) {
    id = `${base}-${n}`;
  }
  taken.add(id);
  return id;
}

/**
 * Add one sub-item per fabric kind under the Fabrics item of a header menu.
 * Each opens the listing with that kind selected. Existing sub-items stay
 * first and unchanged, and a kind they already cover is skipped. Only
 * top-level items qualify because the menu draws one level of sub-items.
 * Returns null when nothing needs to change.
 */
export function addFabricKindMenu(
  menus: unknown,
  catalog: FabricCatalog = DEFAULT_CATALOG
): FabricKindMenuNode[] | null {
  if (!Array.isArray(menus)) {
    return null;
  }
  const parent = findParent(menus, catalog);
  if (!parent) {
    return null;
  }
  const node = menus[parent.index] as FabricKindMenuNode;
  const stored = parseJson(node.children);
  const children: unknown[] = Array.isArray(stored) ? stored : [];
  const covered = new Set(
    children.flatMap((child) => coveredKinds(child, catalog, parent))
  );
  const missing = FABRIC_KINDS.filter((kind) => !covered.has(kind));
  if (missing.length === 0) {
    return null;
  }
  const taken = collectIds(menus);
  const added = missing.map((kind): FabricKindMenuNode => {
    const id = uniqueId(kind, taken);
    return {
      id,
      uuid: id,
      name: kind,
      url: formatUrl(applyFabricKindToUrl(parent.url, kind), parent.absolute),
      type: 'custom',
      newTab: node.newTab === true,
      nofollow: false,
      noReferrer: false,
      children: []
    };
  });
  const nextChildren = [...children, ...added];
  const next = [...menus] as FabricKindMenuNode[];
  next[parent.index] = {
    ...node,
    children: (Array.isArray(stored)
      ? encodeLike(node.children, nextChildren)
      : nextChildren) as FabricKindMenuNode['children']
  };
  return next;
}

/** Same truthy values the menu resolver accepts for `isMain`. */
export function isMainMenuFlag(value: unknown): boolean {
  return [1, '1', 'true', true].includes(value as never);
}

/**
 * Apply the dropdown to stored menu settings. A menu placed in the header
 * qualifies whatever its main-menu flag says, since the editor saves that
 * flag as off by default. Elsewhere only a main menu qualifies.
 * Returns the settings in their stored encoding, or null to leave them.
 */
export function addFabricKindMenuSettings(
  raw: unknown,
  catalog: FabricCatalog,
  inHeader: boolean
): unknown | null {
  const settings = parseJson(raw);
  if (!isRecord(settings) || (!inHeader && !isMainMenuFlag(settings.isMain))) {
    return null;
  }
  const menus = addFabricKindMenu(parseJson(settings.menus), catalog);
  if (!menus) {
    return null;
  }
  return encodeLike(raw, {
    ...settings,
    menus: encodeLike(settings.menus, menus)
  });
}

/** Apply the dropdown to a page-builder draft payload of a menu widget. */
export function addFabricKindMenuDraft(
  payload: unknown,
  catalog: FabricCatalog,
  inHeader: boolean
): JsonObject | null {
  if (!isRecord(payload) || payload.settings == null) {
    return null;
  }
  const settings = addFabricKindMenuSettings(
    payload.settings,
    catalog,
    inHeader
  );
  return settings ? { ...payload, settings } : null;
}
