import { describe, expect, it } from '@jest/globals';
import type { PoolClient } from 'pg';
import migrate from '../../migration/Version-1.0.12.js';
import { FABRIC_KINDS } from '../../services/fabricKind.js';
import {
  addFabricKindMenu,
  addFabricKindMenuDraft,
  addFabricKindMenuSettings,
  type FabricKindMenuNode
} from '../../services/fabricKindMenu.js';

const UUID = '11111111-2222-4333-8444-555555555555';
const catalog = { path: '/fabrics', uuid: UUID };

function kids(node: FabricKindMenuNode): FabricKindMenuNode[] {
  return node.children as FabricKindMenuNode[];
}

describe('addFabricKindMenu', () => {
  it('adds every kind under Fabrics and leaves other items alone', () => {
    const designs = { id: 'd', name: 'Designs', url: '/designs', children: [] };
    const apply = { id: 'a', name: 'Apply Fabric', url: '/apply-fabric' };
    const fabrics = { id: 'f', name: 'Fabrics', url: '/fabrics', children: [] };
    const next = addFabricKindMenu([fabrics, designs, apply], catalog)!;
    expect(next[0]).toMatchObject({
      id: 'f',
      name: 'Fabrics',
      url: '/fabrics'
    });
    expect(kids(next[0]).map((k) => k.name)).toEqual([...FABRIC_KINDS]);
    expect(kids(next[0]).map((k) => k.url)).toEqual(
      FABRIC_KINDS.map((kind) => `/fabrics?kind=${kind}`)
    );
    expect(kids(next[0]).every((k) => k.type === 'custom' && k.id)).toBe(true);
    expect(next[1]).toBe(designs);
    expect(next[2]).toBe(apply);
    expect(fabrics.children).toEqual([]);
  });

  it('changes nothing on a second run', () => {
    const next = addFabricKindMenu(
      [{ name: 'Fabrics', url: '/fabrics' }],
      catalog
    );
    expect(addFabricKindMenu(next, catalog)).toBeNull();
  });

  it.each([
    [{ name: 'Shop', url: '/fabrics/' }, '/fabrics?kind=Cotton'],
    [{ name: 'Shop', url: ' /fabrics#top ' }, '/fabrics?kind=Cotton'],
    [
      { name: 'Shop', url: '/fabrics?page=3&od=asc' },
      '/fabrics?od=asc&kind=Cotton'
    ],
    [{ name: 'Shop', url: '/fr/fabrics' }, '/fr/fabrics?kind=Cotton'],
    [{ name: 'Shop', url: `/category/${UUID}` }, '/fabrics?kind=Cotton'],
    [
      { name: 'Shop', url: `urn:evershop:catalog:category:${UUID}` },
      '/fabrics?kind=Cotton'
    ],
    [{ name: 'Shop', type: 'category', uuid: UUID }, '/fabrics?kind=Cotton'],
    [{ name: ' FABRIC ', url: '' }, '/fabrics?kind=Cotton'],
    [{ name: 'Fabrics', url: '#' }, '/fabrics?kind=Cotton'],
    [{ name: 'Fabrics', url: null }, '/fabrics?kind=Cotton'],
    [{ name: 'Fabrics', url: '/' }, '/fabrics?kind=Cotton'],
    [
      { name: 'Fabrics', url: 'https://shop.test/fabrics' },
      'https://shop.test/fabrics?kind=Cotton'
    ]
  ])('finds the parent %j', (node: FabricKindMenuNode, expected: string) => {
    const next = addFabricKindMenu([node], catalog)!;
    expect(kids(next[0])[0].url).toBe(expected);
    expect(next[0].url).toBe(node.url);
    expect(addFabricKindMenu(next, catalog)).toBeNull();
  });

  it.each([
    [null],
    ['[]'],
    [{}],
    [[]],
    [[null, 4, 'Fabrics', []]],
    [[{ name: '  ', url: '/fabrics' }]],
    [[{ url: '/fabrics' }]],
    [[{ name: 'Apply Fabric', url: '/apply-fabric' }]],
    [[{ name: 'Fabrics', url: '/accessories' }]],
    [[{ name: 'Fabrics', url: 'urn:evershop:catalog:category:other' }]],
    [[{ name: 'Fabrics', url: `urn:evershop:cms:page:${UUID}` }]],
    [[{ name: 'Fabrics', type: 'page', uuid: UUID }]],
    [[{ name: 'Fabrics', url: '//evil.test/fabrics' }]],
    [[{ name: 'Fabrics', url: 'javascript:alert(1)' }]],
    [[{ name: 'Fabrics', url: 'http://' }]],
    [[{ name: 'Fabrics', url: 42 }]],
    [[{ name: 'Partner', url: 'https://other.test/fabrics' }]],
    [[{ name: 'Cotton', url: '/fabrics?kind=Cotton' }]],
    [[{ name: 'Lawn', url: '/fabrics/cotton-lawn' }]],
    [
      [
        {
          name: 'Shop',
          url: '/shop',
          children: [{ name: 'Fabrics', url: '/fabrics' }]
        }
      ]
    ]
  ])('leaves %j alone', (menus) => {
    expect(addFabricKindMenu(menus, catalog)).toBeNull();
  });

  it('fills only one parent and prefers the linked Fabrics item', () => {
    const next = addFabricKindMenu(
      [
        { name: 'Fabrics', url: '/' },
        { name: 'Shop', url: '/fabrics' },
        { name: 'Fabrics', url: '/fabrics' }
      ],
      catalog
    )!;
    expect(next.map((n) => Boolean(n.children))).toEqual([false, false, true]);
  });

  it('keeps existing sub-items and skips kinds they cover', () => {
    const existing = [
      { id: '1', name: 'All fabrics', url: '/fabrics' },
      { id: '2', name: 'Soft cottons', url: '/fabrics?kind=cotton' },
      { id: '3', name: 'modal', url: '/modal-page' },
      {
        id: '4',
        name: 'Bamboo range',
        url: '/fabrics?kind[operation]=eq&kind[value]=Bamboo'
      }
    ];
    const next = addFabricKindMenu(
      [{ name: 'Fabrics', url: '/fabrics', children: existing }],
      catalog
    )!;
    expect(kids(next[0]).slice(0, 4)).toEqual(existing);
    expect(
      kids(next[0])
        .slice(4)
        .map((k) => k.name)
    ).toEqual(['Viscose', 'Tencel', 'Polyester']);
  });

  it('handles malformed and stringified sub-items', () => {
    for (const children of [null, 'oops', {}, 7]) {
      const next = addFabricKindMenu(
        [{ name: 'Fabrics', url: '/fabrics', children }],
        catalog
      )!;
      expect(kids(next[0])).toHaveLength(FABRIC_KINDS.length);
    }
    const next = addFabricKindMenu(
      [
        {
          name: 'Fabrics',
          url: '/fabrics',
          children: '[{"name":"Cotton","url":"/c"}]'
        }
      ],
      catalog
    )!;
    expect(JSON.parse(next[0].children as string)).toHaveLength(
      FABRIC_KINDS.length
    );
  });

  it('never reuses an id already in the menu', () => {
    const next = addFabricKindMenu(
      [
        {
          id: 'fabric-kind-menu-cotton',
          name: 'Fabrics',
          url: '/fabrics',
          newTab: true
        }
      ],
      catalog
    )!;
    expect(kids(next[0])[0].id).toBe('fabric-kind-menu-cotton-2');
    expect(kids(next[0])[0].newTab).toBe(true);
  });
});

describe('addFabricKindMenuSettings', () => {
  const menus = [{ name: 'Fabrics', url: '/fabrics' }];

  it('updates header menus and main menus only', () => {
    expect(
      addFabricKindMenuSettings({ menus, isMain: false }, catalog, true)
    ).toBeTruthy();
    expect(
      addFabricKindMenuSettings({ menus, isMain: '1' }, catalog, false)
    ).toBeTruthy();
    expect(
      addFabricKindMenuSettings({ menus, isMain: false }, catalog, false)
    ).toBeNull();
    expect(addFabricKindMenuSettings({ menus }, catalog, false)).toBeNull();
  });

  it('keeps other settings and the stored encoding', () => {
    const next = addFabricKindMenuSettings(
      JSON.stringify({ menus: JSON.stringify(menus), className: 'x' }),
      catalog,
      true
    ) as string;
    const parsed = JSON.parse(next);
    expect(parsed.className).toBe('x');
    expect(JSON.parse(parsed.menus)[0].children).toHaveLength(
      FABRIC_KINDS.length
    );
  });

  it.each([[null], ['nope'], [[]], [{}], [{ menus: 'nope' }]])(
    'ignores %j',
    (raw) => {
      expect(addFabricKindMenuSettings(raw, catalog, true)).toBeNull();
    }
  );

  it('patches draft payloads that carry settings', () => {
    expect(addFabricKindMenuDraft(null, catalog, true)).toBeNull();
    expect(addFabricKindMenuDraft({ name: 'Menu' }, catalog, true)).toBeNull();
    expect(
      addFabricKindMenuDraft(
        { name: 'Menu', settings: { menus } },
        catalog,
        true
      )
    ).toMatchObject({ name: 'Menu' });
  });
});

describe('migration 1.0.12', () => {
  function fakeDb(rows: Record<string, unknown[]>) {
    const writes: unknown[][] = [];
    const db = {
      query: async (sql: string, params: unknown[]) => {
        if (sql.trim().startsWith('UPDATE')) {
          writes.push(params);
          return { rows: [] };
        }
        const key = Object.keys(rows).find((k) => sql.includes(k));
        return { rows: key ? rows[key] : [] };
      }
    };
    return { db: db as unknown as PoolClient, writes };
  }
  const settings = { menus: [{ name: 'Fabrics', url: '/fabrics' }] };
  const widget = {
    widget_instance_id: 1,
    uuid: UUID,
    settings,
    in_header: true
  };

  it('does nothing without a fabrics category or a menu', async () => {
    const none = fakeDb({});
    await migrate(none.db);
    expect(none.writes).toHaveLength(0);
    const empty = fakeDb({ url_rewrite: [catalog] });
    await migrate(empty.db);
    expect(empty.writes).toHaveLength(0);
  });

  it('works before the draft tables exist', async () => {
    const { db, writes } = fakeDb({
      url_rewrite: [catalog],
      'FROM widget_instance': [widget],
      to_regclass: [{ ready: null }]
    });
    await migrate(db);
    expect(writes).toHaveLength(1);
  });

  it('patches pending drafts and keeps a delete a delete', async () => {
    const { db, writes } = fakeDb({
      url_rewrite: [catalog],
      'FROM widget_instance': [widget],
      to_regclass: [{ ready: 'changeset_operation' }],
      'FROM changeset_operation': [
        {
          changeset_operation_id: 9,
          entity_urn: `urn:evershop:cms:widget_instance:${UUID}`,
          old_payload: { settings },
          new_payload: null
        }
      ]
    });
    await migrate(db);
    expect(writes).toHaveLength(2);
    expect(writes[1][0]).toBe(9);
    expect(writes[1][1]).toContain('/fabrics?kind=Cotton');
    expect(writes[1][2]).toBeNull();
  });
});
