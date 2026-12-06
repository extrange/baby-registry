import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import crypto from 'node:crypto';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || '';

describe.skipIf(!TEST_DATABASE_URL)('Postgres repositories', () => {
  let db;
  let repos;
  let store;
  let hashPassword;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    db = await import('./db.mjs');
    repos = await import('./repositories.mjs');
    store = await import('./store.mjs');
    hashPassword = store.hashPassword;
    await db.runMigrations();
  });

  beforeEach(async () => {
    await repos.truncateAll();
  });

  afterAll(async () => {
    await db.closePool();
  });

  function registryFixture(overrides = {}) {
    return {
      slug: 'test-baby',
      config: {
        motherName: 'Test',
        fatherName: 'Parent',
        mode: 'expecting',
        themeColor: '#b4553f',
        dueDate: '2027-01-01'
      },
      adminPasswordHash: hashPassword('admin-pass'),
      accessPasswordHash: '',
      guestPassword: '',
      passwordReset: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      items: [
        {
          id: 'surprise-us', category: 'surprise', title: 'Surprise Us', image: '', priceSGD: 0,
          needed: 1, note: '', link: null, wildcard: true, permanent: true
        },
        {
          id: 'last-one', category: 'stocking-stuffers', title: 'Last one', image: '',
          priceSGD: 20, needed: 1, note: '', link: null, wildcard: false, permanent: false
        }
      ],
      claims: [],
      wishes: [],
      rsvps: [],
      events: [],
      ...overrides
    };
  }

  async function seed(registry) {
    await db.withTransaction(async (client) => {
      await repos.saveSettings(client, {
        developerPasswordHash: hashPassword('developer-pass'),
        suggestedListSeedVersion: 2
      });
      await repos.saveSuggestedLists(client, [{
        id: 'baby-essentials',
        label: 'Baby essentials',
        items: [{
          id: 'cotton-buds', category: 'stocking-stuffers', title: 'Cotton buds', image: '',
          priceSGD: 2.2, needed: 2, note: '', link: 'https://example.com'
        }]
      }], 'baby-essentials', 2);
      await repos.saveRegistry(client, registry);
    });
  }

  it('round-trips a registry, its children, hashes and suggested lists', async () => {
    const registry = registryFixture({
      accessPasswordHash: hashPassword('guest-pass'),
      guestPassword: 'guest-pass',
      claims: [{
        id: 'claim-1', itemId: 'last-one', guestName: 'Auntie', guestEmail: 'auntie@example.com',
        path: 'A', qty: 1, cashAmount: 0, status: 'approved', wish: 'Hello', giftNote: 'For baby',
        teamVote: 'girl', createdAt: '2026-01-02T00:00:00.000Z'
      }],
      wishes: [{
        id: 'wish-1', name: 'Uncle', email: 'uncle@example.com', message: 'Best wishes',
        vote: 'boy', predictedBirthday: '2027-01-03', createdAt: '2026-01-03T00:00:00.000Z'
      }],
      rsvps: [{
        id: 'rsvp-1', name: 'Cousin', email: '', attending: 'yes', pax: 2, note: '',
        createdAt: '2026-01-04T00:00:00.000Z'
      }],
      events: [{ id: 'event-1', text: 'Auntie claimed a gift.', at: '2026-01-05T00:00:00.000Z' }]
    });
    await seed(registry);

    const loaded = await repos.loadRegistryBySlug('test-baby');
    expect(loaded.slug).toBe('test-baby');
    expect(loaded.config.motherName).toBe('Test');
    expect(loaded.items).toHaveLength(2);
    expect(loaded.claims).toHaveLength(1);
    expect(loaded.claims[0]).toMatchObject({
      itemId: 'last-one',
      itemTitle: 'Last one',
      guestName: 'Auntie',
      teamVote: 'girl'
    });
    expect(loaded.wishes[0]).toMatchObject({ vote: 'boy', predictedBirthday: '2027-01-03' });
    expect(loaded.rsvps[0]).toMatchObject({ attending: 'yes', pax: 2 });
    expect(loaded.events[0]).toMatchObject({ text: 'Auntie claimed a gift.' });
    expect(loaded.guestPassword).toBe('guest-pass');
    expect(store.verifyPassword('guest-pass', loaded.accessPasswordHash)).toBe(true);
    expect(store.verifyPassword('admin-pass', loaded.adminPasswordHash)).toBe(true);

    const lists = await repos.loadSuggestedLists();
    expect(lists.defaultId).toBe('baby-essentials');
    expect(lists.lists).toHaveLength(1);
    expect(lists.lists[0].items[0]).toMatchObject({ id: 'cotton-buds', priceSGD: 2.2, needed: 2 });
  });

  it('serializes concurrent claims for the last unit', async () => {
    await seed(registryFixture());

    const attempt = (name) => repos.mutateRegistry('test-baby', (draft) => {
      const claimed = draft.claims
        .filter((claim) => claim.itemId === 'last-one' && claim.status !== 'released')
        .reduce((sum, claim) => sum + (Number(claim.qty) || 0), 0);
      if (claimed >= 1) throw new db.ApiError(409, 'Just gifted — check out another surprise.');
      draft.claims.push({
        id: crypto.randomBytes(4).toString('hex'),
        itemId: 'last-one',
        guestName: name,
        guestEmail: null,
        path: 'A',
        qty: 1,
        cashAmount: 0,
        status: 'approved',
        wish: '',
        giftNote: '',
        teamVote: null,
        createdAt: new Date().toISOString()
      });
    });

    const results = await Promise.allSettled([attempt('First'), attempt('Second')]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(db.ApiError);
    expect(rejected[0].reason.status).toBe(409);

    const loaded = await repos.loadRegistryBySlug('test-baby');
    expect(loaded.claims).toHaveLength(1);
    expect(loaded.claims[0].itemTitle).toBe('Last one');
  });

  it('persists sessions and clears them by kind and registry', async () => {
    await seed(registryFixture());

    const token = await repos.issueSession('admin', 'test-baby');
    await expect(repos.currentSession(token)).resolves.toEqual({ kind: 'admin', slug: 'test-baby' });

    const visitorToken = await repos.issueSession('visitor', 'test-baby');
    await repos.clearSessions({ kind: 'admin', slug: 'test-baby' });
    await expect(repos.currentSession(token)).resolves.toBeNull();
    await expect(repos.currentSession(visitorToken)).resolves.toEqual({ kind: 'visitor', slug: 'test-baby' });
  });

  it('bootstraps a fresh database with the 19-item standard list', async () => {
    await repos.ensureBootstrap();
    const settings = await repos.getSettings();
    expect(settings.developerPasswordHash).toMatch(/^scrypt\$/);

    const lists = await repos.loadSuggestedLists();
    expect(lists.defaultId).toBe('baby-essentials');
    expect(lists.lists).toHaveLength(1);
    expect(lists.lists[0].items).toHaveLength(19);
  });
});
