import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMigrations, pool, withTransaction } from './db.mjs';
import { normalizeStore } from './store.mjs';
import {
  saveSettings, saveSuggestedLists, saveRegistry, truncateAll
} from './repositories.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

function argValue(name, fallback = '') {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function fail(message) {
  console.error(`[import] ${message}`);
  process.exitCode = 1;
}

function expectedCounts(store) {
  const registries = Object.values(store.registries || {});
  return {
    registries: registries.length,
    items: registries.reduce((sum, registry) => sum + registry.items.length, 0),
    claims: registries.reduce((sum, registry) => sum + registry.claims.length, 0),
    wishes: registries.reduce((sum, registry) => sum + registry.wishes.length, 0),
    rsvps: registries.reduce((sum, registry) => sum + registry.rsvps.length, 0),
    events: registries.reduce((sum, registry) => sum + registry.events.length, 0),
    suggested_lists: store.meta.suggestedLists.length,
    suggested_list_items: store.meta.suggestedLists.reduce((sum, list) => sum + list.items.length, 0)
  };
}

async function actualCounts(client) {
  const { rows } = await client.query(`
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

function validateStore(store) {
  for (const [slug, registry] of Object.entries(store.registries)) {
    if (registry.slug !== slug) throw new Error(`Registry key ${slug} does not match its slug ${registry.slug}.`);
    const itemIds = new Set();
    for (const item of registry.items) {
      if (!item.id || !item.title) throw new Error(`Item ${item.id || '(missing id)'} in ${slug} needs an id and title.`);
      if (itemIds.has(item.id)) throw new Error(`Duplicate item id ${item.id} in ${slug}.`);
      itemIds.add(item.id);
    }
    for (const [name, rows] of [
      ['claim', registry.claims],
      ['wish', registry.wishes],
      ['rsvp', registry.rsvps],
      ['event', registry.events]
    ]) {
      const ids = new Set();
      for (const row of rows) {
        if (!row.id) throw new Error(`A ${name} in ${slug} is missing its id.`);
        if (ids.has(row.id)) throw new Error(`Duplicate ${name} id ${row.id} in ${slug}.`);
        ids.add(row.id);
      }
    }
  }
  const listIds = new Set();
  for (const list of store.meta.suggestedLists) {
    if (!list.id || !list.label) throw new Error('Every suggested list needs an id and label.');
    if (listIds.has(list.id)) throw new Error(`Duplicate suggested list id ${list.id}.`);
    listIds.add(list.id);
    const itemIds = new Set();
    for (const item of list.items) {
      if (!item.id || !item.title) throw new Error(`Suggested item ${item.id || '(missing id)'} in ${list.id} needs an id and title.`);
      if (itemIds.has(item.id)) throw new Error(`Duplicate suggested item id ${item.id} in ${list.id}.`);
      itemIds.add(item.id);
    }
  }
}

async function main() {
  const file = path.resolve(PROJECT_ROOT, argValue('--file', 'server/data/store.json'));
  const dryRun = process.argv.includes('--dry-run');
  const replace = process.argv.includes('--replace');

  if (!fs.existsSync(file)) return fail(`Store file not found: ${file}`);

  const store = normalizeStore(JSON.parse(fs.readFileSync(file, 'utf8')));
  validateStore(store);
  const expected = expectedCounts(store);

  console.log(`[import] source: ${file}`);
  console.log(`[import] found ${expected.registries} registries, ${expected.items} items, ${expected.claims} claims, ${expected.wishes} wishes, ${expected.rsvps} RSVPs, ${expected.events} events.`);
  console.log(`[import] standard lists: ${expected.suggested_lists} (${expected.suggested_list_items} items).`);

  if (dryRun) {
    console.log('[import] dry run complete; nothing written.');
    return;
  }

  await runMigrations();

  const existing = await withTransaction(async (client) => actualCounts(client));
  const hasData = Object.values(existing).some((count) => count > 0);
  if (hasData && !replace) {
    return fail('The database already contains data. Re-run with --replace to overwrite it.');
  }

  await withTransaction(async (client) => {
    if (replace) await truncateAll(client);
    await saveSettings(client, {
      developerPasswordHash: store.meta.developerPasswordHash,
      suggestedListSeedVersion: store.meta.suggestedListSeedVersion
    });
    await saveSuggestedLists(
      client,
      store.meta.suggestedLists,
      store.meta.defaultSuggestedListId,
      store.meta.suggestedListSeedVersion
    );
    for (const registry of Object.values(store.registries)) {
      await saveRegistry(client, registry);
    }

    const actual = await actualCounts(client);
    for (const key of Object.keys(expected)) {
      if (actual[key] !== expected[key]) {
        throw new Error(`Count mismatch for ${key}: expected ${expected[key]}, got ${actual[key]}.`);
      }
    }
  });

  console.log('[import] complete. Database counts match the JSON store.');
}

main()
  .catch((err) => {
    console.error(`[import] failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
