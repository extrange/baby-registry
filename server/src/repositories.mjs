import crypto from 'node:crypto';
import { query, withTransaction, ApiError } from './db.mjs';
import {
  defaultConfig, defaultMeta, defaultSuggestedLists, DEFAULT_SUGGESTED_LIST_ID,
  hashPassword, sha256
} from './store.mjs';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const iso = (value) => (value ? new Date(value).toISOString() : null);
const nowIso = () => new Date().toISOString();

function run(client, text, params = []) {
  return client ? client.query(text, params) : query(text, params);
}

function mapItem(row) {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    image: row.image || '',
    priceSGD: Number(row.price_sgd) || 0,
    needed: Number(row.needed) || 1,
    note: row.note || '',
    link: row.link || null,
    wildcard: !!row.wildcard,
    permanent: !!row.permanent
  };
}

function mapClaim(row) {
  return {
    id: row.id,
    itemId: row.item_id,
    itemTitle: row.item_title || '',
    guestName: row.guest_name || null,
    guestEmail: row.guest_email || null,
    path: row.path,
    qty: Number(row.qty) || 0,
    cashAmount: Number(row.cash_amount) || 0,
    buyElsewhere: !!row.buy_elsewhere,
    status: row.status,
    wish: row.wish || '',
    giftNote: row.gift_note || '',
    teamVote: row.team_vote || null,
    createdAt: iso(row.created_at)
  };
}

function mapRegistryRow(row) {
  return {
    id: row.id,
    slug: row.slug,
    config: {
      ...defaultConfig(),
      ...(row.config && typeof row.config === 'object' ? row.config : {})
    },
    adminPasswordHash: row.admin_password_hash,
    accessPasswordHash: row.access_password_hash || '',
    guestPassword: row.guest_password || '',
    passwordReset: row.reset_token_hash
      ? {
          tokenHash: row.reset_token_hash,
          expiresAt: row.reset_expires_at ? new Date(row.reset_expires_at).getTime() : 0,
          requestedAt: row.reset_requested_at ? new Date(row.reset_requested_at).getTime() : 0
        }
      : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    items: [],
    claims: [],
    wishes: [],
    rsvps: [],
    events: []
  };
}

export async function loadRegistryBySlug(slug, { client = null, forUpdate = false } = {}) {
  const normalized = String(slug || '').toLowerCase();
  const lock = forUpdate ? ' for update' : '';
  const { rows } = await run(client, `select * from registries where slug = $1${lock}`, [normalized]);
  if (!rows[0]) return null;

  const registry = mapRegistryRow(rows[0]);
  const items = await run(client, 'select * from items where registry_id = $1 order by position, id', [registry.id]);
  const claims = await run(client, 'select * from claims where registry_id = $1 order by created_at, id', [registry.id]);
  const wishes = await run(client, 'select * from wishes where registry_id = $1 order by created_at, id', [registry.id]);
  const rsvps = await run(client, 'select * from rsvps where registry_id = $1 order by created_at, id', [registry.id]);
  const events = await run(client, 'select * from events where registry_id = $1 order by created_at desc, id', [registry.id]);

  registry.items = items.rows.map(mapItem);
  registry.claims = claims.rows.map(mapClaim);
  registry.wishes = wishes.rows.map((row) => ({
    id: row.id,
    name: row.name || null,
    email: row.email || null,
    message: row.message || '',
    vote: row.vote || null,
    predictedBirthday: row.predicted_birthday || null,
    hidden: !!row.hidden,
    createdAt: iso(row.created_at)
  }));
  registry.rsvps = rsvps.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email || null,
    attending: row.attending,
    pax: Number(row.pax) || 0,
    note: row.note || '',
    createdAt: iso(row.created_at)
  }));
  registry.events = events.rows.map((row) => ({
    id: row.id,
    text: row.text,
    at: iso(row.created_at)
  }));

  return registry;
}

export async function getRegistrySlugs() {
  const { rows } = await query('select slug from registries order by created_at');
  return rows.map((row) => row.slug);
}

export async function registryExists(slug) {
  const { rowCount } = await query('select 1 from registries where slug = $1', [String(slug || '').toLowerCase()]);
  return rowCount > 0;
}

export async function saveRegistry(client, registry) {
  const updatedAt = registry.updatedAt || nowIso();
  let registryId = registry.id;

  if (!registryId) {
    const { rows } = await client.query(
      `insert into registries
        (slug, config, admin_password_hash, access_password_hash, guest_password,
         reset_token_hash, reset_expires_at, reset_requested_at, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       returning id`,
      [
        registry.slug,
        JSON.stringify(registry.config || {}),
        registry.adminPasswordHash,
        registry.accessPasswordHash || '',
        registry.guestPassword || '',
        registry.passwordReset?.tokenHash || null,
        registry.passwordReset?.expiresAt ? new Date(registry.passwordReset.expiresAt) : null,
        registry.passwordReset?.requestedAt ? new Date(registry.passwordReset.requestedAt) : null,
        registry.createdAt || updatedAt,
        updatedAt
      ]
    );
    registryId = rows[0].id;
    registry.id = registryId;
  } else {
    await client.query(
      `update registries
          set slug = $2,
              config = $3,
              admin_password_hash = $4,
              access_password_hash = $5,
              guest_password = $6,
              reset_token_hash = $7,
              reset_expires_at = $8,
              reset_requested_at = $9,
              updated_at = $10
        where id = $1`,
      [
        registryId,
        registry.slug,
        JSON.stringify(registry.config || {}),
        registry.adminPasswordHash,
        registry.accessPasswordHash || '',
        registry.guestPassword || '',
        registry.passwordReset?.tokenHash || null,
        registry.passwordReset?.expiresAt ? new Date(registry.passwordReset.expiresAt) : null,
        registry.passwordReset?.requestedAt ? new Date(registry.passwordReset.requestedAt) : null,
        updatedAt
      ]
    );
  }

  await client.query('delete from items where registry_id = $1', [registryId]);
  await client.query('delete from claims where registry_id = $1', [registryId]);
  await client.query('delete from wishes where registry_id = $1', [registryId]);
  await client.query('delete from rsvps where registry_id = $1', [registryId]);
  await client.query('delete from events where registry_id = $1', [registryId]);

  const itemTitle = new Map();
  for (const [index, item] of (registry.items || []).entries()) {
    itemTitle.set(item.id, item.title);
    await client.query(
      `insert into items
        (registry_id, id, position, title, category, image, price_sgd, needed, note, link, wildcard, permanent)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        registryId, item.id, index, item.title, item.category || 'stocking-stuffers',
        item.image || null, Number(item.priceSGD) || 0,
        Math.max(1, Math.min(999, Math.trunc(Number(item.needed) || 1))),
        item.note || '', item.link || null, !!item.wildcard, !!item.permanent
      ]
    );
  }

  for (const claim of registry.claims || []) {
    await client.query(
      `insert into claims
        (registry_id, id, item_id, item_title, guest_name, guest_email, path, qty, cash_amount,
         buy_elsewhere, status, wish, gift_note, team_vote, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        registryId, claim.id, claim.itemId, claim.itemTitle || itemTitle.get(claim.itemId) || claim.itemId,
        claim.guestName || null, claim.guestEmail || null, claim.path === 'B' ? 'B' : 'A',
        Math.max(0, Math.trunc(Number(claim.qty) || 0)), Number(claim.cashAmount) || 0, !!claim.buyElsewhere,
        claim.status || 'approved', claim.wish || '', claim.giftNote || '',
        claim.teamVote === 'boy' || claim.teamVote === 'girl' ? claim.teamVote : null,
        claim.createdAt || updatedAt
      ]
    );
  }

  for (const wish of registry.wishes || []) {
    await client.query(
      `insert into wishes
        (registry_id, id, name, email, message, vote, predicted_birthday, hidden, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        registryId, wish.id, wish.name || null, wish.email || null, wish.message || '',
        wish.vote === 'boy' || wish.vote === 'girl' ? wish.vote : null,
        wish.predictedBirthday || null, !!wish.hidden, wish.createdAt || updatedAt
      ]
    );
  }

  for (const rsvp of registry.rsvps || []) {
    await client.query(
      `insert into rsvps
        (registry_id, id, name, email, attending, pax, note, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        registryId, rsvp.id, rsvp.name, rsvp.email || null, rsvp.attending === 'no' ? 'no' : 'yes',
        Math.max(0, Math.trunc(Number(rsvp.pax) || 0)), rsvp.note || '', rsvp.createdAt || updatedAt
      ]
    );
  }

  for (const event of registry.events || []) {
    await client.query(
      `insert into events (registry_id, id, text, created_at) values ($1,$2,$3,$4)`,
      [registryId, event.id, event.text, event.at || event.createdAt || updatedAt]
    );
  }

  return registry;
}

export async function createRegistry(registry) {
  return withTransaction(async (client) => {
    await saveRegistry(client, registry);
    return registry;
  });
}

/**
 * Serialize all writes for one registry behind its row lock, then persist the
 * fully loaded aggregate. The dataset is small enough that this is simpler and
 * safer than maintaining a bespoke write path per endpoint.
 */
export async function mutateRegistry(slug, fn) {
  return withTransaction(async (client) => {
    const registry = await loadRegistryBySlug(slug, { client, forUpdate: true });
    if (!registry) throw new ApiError(404, 'Registry not found.');
    const value = await fn(registry, client);
    registry.updatedAt = nowIso();
    await saveRegistry(client, registry);
    return { value, registry };
  });
}

export async function listAllRegistries() {
  const { rows } = await query('select slug from registries order by created_at desc');
  return Promise.all(rows.map((row) => loadRegistryBySlug(row.slug)));
}

export async function deleteRegistry(slug) {
  const { rowCount } = await query('delete from registries where slug = $1', [String(slug || '').toLowerCase()]);
  return rowCount > 0;
}

/* ---------------- settings + suggested lists ---------------- */

export async function getSettings(client = null) {
  const { rows } = await run(client, 'select * from app_settings where id = true');
  if (!rows[0]) return null;
  return {
    developerPasswordHash: rows[0].developer_password_hash,
    suggestedListSeedVersion: Number(rows[0].suggested_list_seed_version) || 2,
    updatedAt: iso(rows[0].updated_at)
  };
}

export async function saveSettings(client, { developerPasswordHash, suggestedListSeedVersion }) {
  await client.query(
    `insert into app_settings (id, developer_password_hash, suggested_list_seed_version, updated_at)
     values (true, $1, $2, now())
     on conflict (id) do update
       set developer_password_hash = excluded.developer_password_hash,
           suggested_list_seed_version = excluded.suggested_list_seed_version,
           updated_at = now()`,
    [developerPasswordHash, Number(suggestedListSeedVersion) || 2]
  );
}

export async function updateDeveloperPassword(developerPasswordHash) {
  await query(
    `insert into app_settings (id, developer_password_hash, suggested_list_seed_version, updated_at)
     values (true, $1, 2, now())
     on conflict (id) do update
       set developer_password_hash = excluded.developer_password_hash,
           updated_at = now()`,
    [developerPasswordHash]
  );
}

export async function loadSuggestedLists(client = null) {
  const listsResult = await run(client, 'select * from suggested_lists order by position, id');
  const itemsResult = await run(client, 'select * from suggested_list_items order by list_id, position, id');
  const lists = listsResult.rows.map((row) => ({
    id: row.id,
    label: row.label,
    items: []
  }));
  const byId = new Map(lists.map((list) => [list.id, list]));
  for (const row of itemsResult.rows) {
    byId.get(row.list_id)?.items.push(mapItem(row));
  }
  const defaultRow = listsResult.rows.find((row) => row.is_default);
  return {
    lists,
    defaultId: defaultRow?.id || lists[0]?.id || DEFAULT_SUGGESTED_LIST_ID
  };
}

export async function saveSuggestedLists(client, lists, defaultId, seedVersion = 2) {
  await client.query('delete from suggested_lists');
  for (const [index, list] of lists.entries()) {
    await client.query(
      `insert into suggested_lists (id, label, position, is_default, seed_version)
       values ($1,$2,$3,$4,$5)`,
      [list.id, list.label, index, list.id === defaultId, Number(seedVersion) || 2]
    );
    for (const [itemIndex, item] of (list.items || []).entries()) {
      await client.query(
        `insert into suggested_list_items
          (list_id, id, position, title, category, image, price_sgd, needed, note, link)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          list.id, item.id, itemIndex, item.title, item.category || 'stocking-stuffers',
          item.image || null, Number(item.priceSGD) || 0,
          Math.max(1, Math.min(999, Math.trunc(Number(item.needed) || 1))),
          item.note || '', item.link || null
        ]
      );
    }
  }
}

export async function replaceSuggestedLists(lists, defaultId, seedVersion = 2) {
  return withTransaction((client) => saveSuggestedLists(client, lists, defaultId, seedVersion));
}

export async function ensureBootstrap() {
  const settings = await getSettings();
  const { lists } = await loadSuggestedLists();

  if (!settings || !lists.length) {
    const meta = settings
      ? { suggestedLists: defaultSuggestedLists(), defaultSuggestedListId: DEFAULT_SUGGESTED_LIST_ID, suggestedListSeedVersion: settings.suggestedListSeedVersion }
      : defaultMeta();
    await withTransaction(async (client) => {
      const current = await getSettings(client);
      if (!current) {
        await saveSettings(client, {
          developerPasswordHash: hashPassword(process.env.DEVELOPER_PASSWORD || 'admin123'),
          suggestedListSeedVersion: meta.suggestedListSeedVersion
        });
      }
      const existing = await client.query('select 1 from suggested_lists limit 1');
      if (!existing.rowCount) {
        await saveSuggestedLists(client, meta.suggestedLists, meta.defaultSuggestedListId, meta.suggestedListSeedVersion);
      }
    });
    console.log('[db] bootstrapped settings and standard registry lists.');
  }
}

export async function databaseSummary() {
  const { rows } = await query(`
    select
      (select count(*) from registries)::int as registries,
      (select count(*) from items)::int as items,
      (select count(*) from claims)::int as claims,
      (select count(*) from wishes)::int as wishes,
      (select count(*) from rsvps)::int as rsvps,
      (select count(*) from events)::int as events,
      (select count(*) from suggested_lists)::int as suggested_lists,
      (select count(*) from suggested_list_items)::int as suggested_list_items
  `);
  return rows[0];
}

export async function truncateAll(client = null) {
  await run(client, 'truncate table registries, suggested_lists, app_settings, sessions cascade');
}

/* ---------------- sessions ---------------- */

export async function issueSession(kind, slug = null) {
  const token = crypto.randomBytes(24).toString('hex');
  let registryId = null;
  if (slug) {
    const { rows } = await query('select id from registries where slug = $1', [String(slug).toLowerCase()]);
    if (!rows[0]) throw new ApiError(404, 'Registry not found.');
    registryId = rows[0].id;
  }
  await query('delete from sessions where expires_at < now()');
  await query(
    `insert into sessions (token_hash, kind, registry_id, expires_at)
     values ($1,$2,$3,$4)`,
    [sha256(token), kind, registryId, new Date(Date.now() + SESSION_TTL_MS)]
  );
  return token;
}

export async function currentSession(token) {
  if (!token) return null;
  const { rows } = await query(
    `select s.kind, r.slug
       from sessions s
       left join registries r on r.id = s.registry_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)]
  );
  if (!rows[0]) return null;
  return { kind: rows[0].kind, slug: rows[0].slug || null };
}

export async function clearSessions({ kind = null, slug = null } = {}) {
  const clauses = [];
  const params = [];
  if (kind) {
    params.push(kind);
    clauses.push(`kind = $${params.length}`);
  }
  if (slug) {
    params.push(String(slug).toLowerCase());
    clauses.push(`registry_id = (select id from registries where slug = $${params.length})`);
  }
  const where = clauses.length ? ` where ${clauses.join(' and ')}` : '';
  await query(`delete from sessions${where}`, params);
}
