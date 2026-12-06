import { describe, it, expect } from 'vitest';
import {
  defaultStore, defaultMeta, normalizeStore, normalizeRegistry, normalizeSuggestedLists, seedItems,
  hashPassword, verifyPassword, sha256, slugify, isValidSlug, uniqueSlug, uniqueRandomSlug,
  SURPRISE_ID, DEFAULT_SUGGESTED_LIST_ID
} from './store.mjs';

describe('multi-registry store', () => {
  it('starts with no registries and a hashed developer password', () => {
    const store = defaultStore();
    expect(store.registries).toEqual({});
    expect(store.meta.developerPasswordHash).toMatch(/^scrypt\$/);
    expect(verifyPassword(process.env.DEVELOPER_PASSWORD || 'admin123', store.meta.developerPasswordHash)).toBe(true);
  });

  it('seeds the standard gift list with working details', () => {
    const items = seedItems();
    const ids = new Set(items.map((i) => i.id));
    expect(items).toHaveLength(19);
    expect(ids.size).toBe(items.length);
    expect(items.some((i) => i.wildcard)).toBe(false);
    expect(items.every((i) => i.link.startsWith('https://'))).toBe(true);
    expect(items.every((i) => i.image.startsWith('https://'))).toBe(true);
    expect(items.find((i) => i.id === 'baby-wipes')).toMatchObject({
      needed: 1,
      link: 'https://s.shopee.sg/4qHl3WNlsC'
    });
    expect(items.find((i) => i.id === 'huggies-platinum-nb')?.needed).toBe(3);
  });
});

describe('standard suggested lists', () => {
  it('starts with a default baby essentials list', () => {
    const meta = defaultMeta();
    expect(meta.defaultSuggestedListId).toBe(DEFAULT_SUGGESTED_LIST_ID);
    expect(meta.suggestedLists).toHaveLength(1);
    expect(meta.suggestedLists[0].items).toHaveLength(19);
    expect(meta.suggestedListSeedVersion).toBe(2);
  });

  it('migrates the old single suggestedItems array', () => {
    const meta = { suggestedItems: [{ id: 'kept', title: 'Kept item' }] };
    normalizeSuggestedLists(meta);
    expect(meta.suggestedItems).toBeUndefined();
    expect(meta.suggestedLists[0].id).toBe(DEFAULT_SUGGESTED_LIST_ID);
    expect(meta.suggestedLists[0].items[0].title).toBe('Kept item');
    expect(meta.suggestedLists[0].items.some((item) => item.id === 'rotho-baby-bath-tub')).toBe(true);
  });
});

describe('password hashing', () => {
  it('uses salted scrypt for new passwords', () => {
    const first = hashPassword('a-long-password');
    const second = hashPassword('a-long-password');
    expect(first).toMatch(/^scrypt\$/);
    expect(first).not.toBe(second);
    expect(verifyPassword('a-long-password', first)).toBe(true);
    expect(verifyPassword('wrong-password', first)).toBe(false);
  });

  it('still verifies legacy sha256 hashes', () => {
    expect(verifyPassword('admin123', sha256('admin123'))).toBe(true);
    expect(verifyPassword('nope', sha256('admin123'))).toBe(false);
  });
});

describe('registry slugs', () => {
  it('slugifies parent names', () => {
    expect(slugify('Aurora & Elias')).toBe('aurora-elias');
    expect(slugify('  Our Baby!! ')).toBe('our-baby');
  });

  it('rejects reserved or malformed slugs', () => {
    expect(isValidSlug('aurora-elias')).toBe(true);
    expect(isValidSlug('ab')).toBe(false);
    expect(isValidSlug('admin')).toBe(false);
    expect(isValidSlug('Aurora')).toBe(false);
  });

  it('suffixes duplicate slugs', () => {
    expect(uniqueSlug({}, 'our-baby')).toBe('our-baby');
    expect(uniqueSlug({ 'our-baby': {} }, 'our-baby')).toBe('our-baby-2');
    expect(uniqueSlug({ 'our-baby': {}, 'our-baby-2': {} }, 'our-baby')).toBe('our-baby-3');
  });

  it('adds a random suffix when a requested slug is taken', () => {
    expect(uniqueRandomSlug({}, 'our-baby')).toBe('our-baby');
    expect(uniqueRandomSlug({ 'our-baby': {} }, 'our-baby')).toMatch(/^our-baby-[0-9a-f]{4}$/);
  });

  it('keeps random-suffix slugs within the 60-character limit', () => {
    const long = 'a'.repeat(56);
    const slug = uniqueRandomSlug({ [long]: {} }, long);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(isValidSlug(slug)).toBe(true);
  });
});

describe('normalizeRegistry()', () => {
  it('adds the permanent Surprise card and defaults', () => {
    const registry = normalizeRegistry({
      slug: 'test-baby',
      config: { motherName: 'Test', fatherName: 'Parent' },
      items: [],
      claims: []
    });
    const wildcard = registry.items.find((i) => i.wildcard);
    expect(wildcard.id).toBe(SURPRISE_ID);
    expect(wildcard.permanent).toBe(true);
    expect(registry.config.mode).toBe('expecting');
    expect(registry.config.themeColor).toBe('#b4553f');
    expect(registry.config.giftsEnabled).toBeUndefined();
    expect(registry.config.genderPredictionsEnabled).toBe(false);
    expect(registry.config.birthdayPredictionsEnabled).toBe(false);
    expect(registry.config.paynowQR).toBe('');
    expect(registry.config.paynowDefaultAmount).toBe(10);
    expect(registry.config.adminEmail).toBe('');
    expect(registry.config.emailNotifications).toBe(false);
    expect(registry.config.suggestedListId).toBe(DEFAULT_SUGGESTED_LIST_ID);
    expect(registry.config.wishBackdrop).toBe('');
    expect(registry.guestPassword).toBe('');
    expect(registry.wishes).toEqual([]);
    expect(registry.rsvps).toEqual([]);
    expect(registry.adminPasswordHash).toMatch(/^scrypt\$/);
  });

  it('maps a legacy preset theme name to its colour', () => {
    const registry = normalizeRegistry({
      slug: 'legacy-theme',
      config: { motherName: 'Test', theme: 'ocean' }
    });
    expect(registry.config.themeColor).toBe('#2c4e6e');
    expect(registry.config.theme).toBeUndefined();
  });

  it('keeps an explicit theme colour over a legacy theme name', () => {
    const registry = normalizeRegistry({
      slug: 'explicit-theme',
      config: { motherName: 'Test', theme: 'rose', themeColor: '#123456' }
    });
    expect(registry.config.themeColor).toBe('#123456');
  });

  it('maps the old prediction toggle to the two guess questions', () => {
    const registry = normalizeRegistry({
      slug: 'legacy-predictions',
      config: { motherName: 'Test', predictionsEnabled: true }
    });
    expect(registry.config.genderPredictionsEnabled).toBe(true);
    expect(registry.config.birthdayPredictionsEnabled).toBe(true);
    expect(registry.config.predictionsEnabled).toBeUndefined();
  });
});

describe('normalizeStore() migration', () => {
  it('migrates the original single-registry store into a slugged registry', () => {
    const legacy = {
      config: {
        eventName: 'Old shower',
        motherName: 'Aurora',
        fatherName: 'Elias',
        eventDate: '2026-12-20T17:00:00+08:00',
        location: 'Old location',
        giftsEnabled: false,
        adminPasswordHash: sha256('old-password')
      },
      items: [
        { id: 'toys-surprise', title: 'Surprise Me', note: 'Anything soft', wildcard: true }
      ],
      claims: [],
      wishes: [{ id: 'w1', name: 'Auntie', message: 'Hello', createdAt: '2026-01-01T00:00:00Z' }]
    };

    const normalized = normalizeStore(legacy);
    expect(Object.keys(normalized.registries)).toEqual(['aurora-elias']);
    expect(normalized.meta.developerPasswordHash).toMatch(/^scrypt\$/);

    const registry = normalized.registries['aurora-elias'];
    expect(registry.slug).toBe('aurora-elias');
    expect(registry.config.mode).toBe('expecting');
    expect(registry.config.themeColor).toBe('#b4553f');
    expect(registry.config.dueDate).toBe('2026-12-20');
    expect(registry.config.eventLocation).toBe('Old location');
    expect(registry.config.eventEnabled).toBe(true);
    expect(registry.config.giftsEnabled).toBeUndefined();
    expect(registry.config.surpriseTitle).toBe('Surprise Us');
    expect(registry.config.surpriseNote).toBe('Anything soft');
    expect(registry.accessPasswordHash).toBe('');
    expect(verifyPassword('old-password', registry.adminPasswordHash)).toBe(true);
    expect(registry.items[0].permanent).toBe(true);
    expect(registry.wishes).toHaveLength(1);
    expect(registry.rsvps).toEqual([]);
  });

  it('preserves an existing multi-registry store', () => {
    const normalized = normalizeStore({
      meta: { developerPasswordHash: hashPassword('dev-pass') },
      registries: {
        'our-baby': {
          slug: 'our-baby',
          config: { motherName: 'A', fatherName: 'B' },
          items: [],
          claims: []
        }
      }
    });
    expect(Object.keys(normalized.registries)).toEqual(['our-baby']);
    expect(normalized.registries['our-baby'].items.some((i) => i.wildcard)).toBe(true);
  });
});
