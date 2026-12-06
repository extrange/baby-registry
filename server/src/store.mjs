import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_DIR = path.join(__dirname, '..');
export const DATA_DIR = path.join(SERVER_DIR, 'data');
export const UPLOAD_DIR = path.join(SERVER_DIR, 'uploads');
export const STORE_PATH = path.join(DATA_DIR, 'store.json');

export function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

/** scrypt hashes new passwords; sha256 verification keeps old stores working. */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  const value = String(stored);
  if (value.startsWith('scrypt$')) {
    const [, salt, hash] = value.split('$');
    if (!salt || !hash) return false;
    const candidate = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  }
  return sha256(password) === value;
}

const DEVELOPER_PASSWORD_DEFAULT = 'admin123';

/** The one gift card every registry keeps, no matter what. */
export const SURPRISE_ID = 'surprise-us';

export const EVENT_TYPES = {
  'baby-shower': 'Baby Shower',
  'first-month': 'Baby’s 1st Month',
  'hundred-days': 'Baby 100 Days',
  other: 'Celebration'
};

export const MODES = {
  expecting: 'Baby shower · expecting',
  born: 'Baby just born'
};

export const DEFAULT_SURPRISE_IMAGE = 'https://img.magnific.com/free-photo/festive-background-with-gift-box-flowers_169016-50129.jpg?semt=ais_hybrid&w=740&q=80';

export const DEFAULT_THEME_COLOR = '#B4553F';

export const LEGACY_THEME_COLORS = {
  warm: '#B4553F',
  lavender: '#6D468F',
  rose: '#9A5169',
  sage: '#5F773C',
  ocean: '#2C4E6E',
  sunshine: '#8A6124',
  classic: '#B07B4C'
};

export function isThemeColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}

export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'assets', 'create', 'developer', 'health', 'login',
  'new', 'r', 'registry', 'uploads'
]);

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

function cleanSlug(value) {
  const slug = slugify(value);
  if (!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/.test(slug)) return '';
  if (RESERVED_SLUGS.has(slug)) return '';
  return slug;
}

export function isValidSlug(value) {
  return !!cleanSlug(value) && String(value || '').toLowerCase() === String(value || '');
}

export function uniqueSlug(registries, base) {
  const registriesBySlug = registries || {};
  let root = cleanSlug(base) || 'our-baby';
  if (!registriesBySlug[root]) return root;
  let index = 2;
  while (registriesBySlug[`${root}-${index}`]) index++;
  return `${root}-${index}`;
}

/** Prefer a readable slug; if it is taken, append four random hex characters. */
export function uniqueRandomSlug(registries, base) {
  const registriesBySlug = registries || {};
  const root = (cleanSlug(base) || 'our-baby').slice(0, 54).replace(/-+$/g, '') || 'our-baby';
  if (!registriesBySlug[root]) return root;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = `${root}-${crypto.randomBytes(2).toString('hex')}`;
    if (!registriesBySlug[candidate]) return candidate;
  }
  return uniqueSlug(registriesBySlug, root);
}

function defaultConfig() {
  return {
    /* Who the registry is for */
    motherName: '',
    fatherName: '',
    babyName: '',
    mode: 'expecting',
    themeColor: DEFAULT_THEME_COLOR,

    /* Timeline: one of these powers the landing-page countdown */
    dueDate: '',
    birthDate: '',

    /* Optional celebration + RSVP */
    eventEnabled: false,
    eventType: 'baby-shower',
    eventDate: '',
    eventLocation: '',
    rsvpEnabled: true,

    /* Wish wall */
    wishHeadline: 'Send your cherished wishes to the baby',
    wishSubline: 'Share baby tips, suggestions and blessings!',
    genderPredictionsEnabled: false,
    birthdayPredictionsEnabled: false,

    /* Gifts are always part of every registry. */
    surpriseTitle: 'Surprise Us',
    surpriseNote: 'Prefer to choose something yourself? Pick anything you love for the little one — or chip in via PayNow and we’ll do the shopping.',
    suggestedListId: DEFAULT_SUGGESTED_LIST_ID,

    /* Contact + payment */
    contact: '',
    adminEmail: '',
    emailNotifications: false,
    paynowQR: '',
    paynowPhone: '',
    paynowDefaultAmount: 10,
    wishBackdrop: '',

    /* Display */
    spoilerMode: false,
    snowfallDefault: false
  };
}

/** Standard baby-essentials list offered as the suggested starting gift list. */
export function seedItems() {
  return [
    { id: 'cotton-buds', category: 'stocking-stuffers', title: 'Baby Cotton Buds / Swabs',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-824i9-mpyesp8frx8hb4',
      priceSGD: 2.20, needed: 2, link: 'https://s.shopee.sg/60TiRol2gs',
      note: 'Gentle double-headed swabs for tiny ears and cleanups.' },
    { id: 'baby-wipes', category: 'stocking-stuffers', title: 'Baby Wipes',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134201-8259g-msf2mvamipl559',
      priceSGD: 12.30, needed: 1, link: 'https://s.shopee.sg/4qHl3WNlsC',
      note: 'Soft wipes for everyday cleanups.' },
    { id: 'hooded-towel', category: 'cozy-wear', title: 'Baby Hooded Towel (2-pack)',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-825ad-mvoc5u1rv9c449',
      priceSGD: 11.63, needed: 1, link: 'https://s.shopee.sg/5AubTf6x0f',
      note: 'One pack with two soft hooded towels.' },
    { id: 'facecloth-burp-set', category: 'stocking-stuffers', title: 'Baby Facecloth & Burp Cloth Set (5 pcs)',
      image: 'https://down-sg.img.susercontent.com/file/ed53e501b7caf45fd6602091621a3d39',
      priceSGD: 8.20, needed: 1, link: 'https://s.shopee.sg/LpM5q1nNJ',
      note: 'Five soft cotton facecloths for baths, burping and everyday cleanups.' },
    { id: 'silicone-ball-teether', category: 'playtime', title: 'Silicone Ball Rattle & Teether',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134201-823oe-mp4ig0y7m9e34d',
      priceSGD: 9.63, needed: 1, link: 'https://s.shopee.sg/1gKjh0i7IB',
      note: 'Sensory ball rattle and teether for little hands.' },
    { id: 'rotho-baby-bath-tub', category: 'sleigh', title: 'Rotho Babydesign Bath Tub (TOP Series)',
      image: 'https://down-sg.img.susercontent.com/file/5f053b453fe260324a0e2309af478879',
      priceSGD: 35.37, needed: 1, link: 'https://s.shopee.sg/2VtqxWz80N',
      note: 'Ergonomic baby bath tub in seven colour choices.' },
    { id: 'kodomo-bath-wash', category: 'stocking-stuffers', title: 'Kodomo Baby Bath Wash (1L)',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-825a6-mtgtko9t23nn48',
      priceSGD: 7.64, needed: 2, link: 'https://s.shopee.sg/60TiRtV4En',
      note: 'Gentle bath wash for everyday use.' },
    { id: 'kodomo-laundry-detergent', category: 'stocking-stuffers', title: 'Kodomo Baby Laundry Detergent Nature Care (2L)',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-825a6-mt5bafumdcsn93',
      priceSGD: 15.94, needed: 1, link: 'https://s.shopee.sg/9zzrDJwydh',
      note: 'Gentle laundry care for baby clothes.' },
    { id: 'nursing-pillow', category: 'sleigh', title: 'Nursing Pillow',
      image: 'https://down-sg.img.susercontent.com/file/5b8b9ebbd1040b795f931d88ca5e272c',
      priceSGD: 16.35, needed: 1, link: 'https://s.shopee.sg/9pgR3RK428',
      note: 'Support for feeding and cuddle time.' },
    { id: 'huggies-platinum-nb', category: 'stocking-stuffers', title: 'Huggies Platinum Naturemade Tape Diapers (NB)',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-8259w-mtex2omcptzd6f',
      priceSGD: 14.95, needed: 3, link: 'https://s.shopee.sg/40ie4R6pkH',
      note: 'Soft newborn diapers for the first weeks.' },
    { id: 'applecrumby-newborn-diapers', category: 'stocking-stuffers', title: 'Applecrumby AirPlus Overnight Newborn Diapers (4 packs, Mini)',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-7rdyv-md027rlwmgtzfe',
      priceSGD: 16.90, needed: 1, link: 'https://s.shopee.sg/40ieYtDrA1',
      note: 'Four mini packs of chlorine-free overnight newborn diapers.' },
    { id: 'kodomo-bottle-cleanser', category: 'stocking-stuffers', title: 'KODOMO Cleanser for Baby Bottle & Accessories 750ml',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-7rcfd-ls6to4vwjcbu4f',
      priceSGD: 11.90, needed: 1, link: 'https://s.shopee.sg/60TiSVTk12',
      note: 'Cleans bottles and feeding accessories.' },
    { id: 'avent-125ml', category: 'stocking-stuffers', title: 'Philips Avent Natural Response Baby Bottle with Airfree Vent 2x125ml',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134201-7rdwf-m02ovskwc1iy45',
      priceSGD: 28.90, needed: 1, link: 'https://s.shopee.sg/1qe9UuPQUU',
      note: 'Anti-colic bottles for tiny tummies.' },
    { id: 'pigeon-softouch', category: 'stocking-stuffers', title: 'Pigeon Softouch BPP Nursing Bottle PPSU Logo (160ml)',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134301-7repo-m1zqmimkvws586',
      priceSGD: 22.53, needed: 1, link: 'https://s.shopee.sg/2LaQ5vylW1',
      note: 'Soft-touch teat in a PPSU bottle.' },
    { id: 'bamboo-swaddle-sleep-sack', category: 'cozy-wear', title: 'Bamboo Baby Swaddle Sleep Sack',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134201-823q7-mpbue3zy4xe5f1',
      priceSGD: 15.90, needed: 1, link: 'https://shopee.sg/product/1409409255/46762057257',
      note: 'Breathable bamboo for snug sleep.' },
    { id: 'love-to-dream-swaddle', category: 'cozy-wear', title: 'Love to Dream Swaddle UP Original 1.0 TOG',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-82616-mln10heylw5c33',
      priceSGD: 55.90, needed: 1, link: 'https://s.shopee.sg/7pvMeOEAOc',
      note: 'Arms-up swaddle for comfortable sleep.' },
    { id: 'storage-trolley', category: 'sleigh', title: 'Baby Multipurpose Storage Trolley',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-81zu2-mmx083p7adxh9c',
      priceSGD: 14.21, needed: 1, link: 'https://s.shopee.sg/30q6uMJxNy',
      note: 'A rolling home for baby essentials.' },
    { id: 'musical-play-gym', category: 'playtime', title: 'Musical Baby Play Gym Mat',
      image: 'https://down-sg.img.susercontent.com/file/sg-11134207-7rd4k-lve26e24rv1g00',
      priceSGD: 77.35, needed: 1, link: 'https://s.shopee.sg/8pntrivcFs',
      note: 'Playtime magic for tiny minds.' },
    { id: 'changing-table', category: 'sleigh', title: 'Mobile Diaper Changing Table',
      image: 'https://down-sg.img.susercontent.com/file/cn-11134207-820l4-mubjj5fhszk7c3',
      priceSGD: 96.05, needed: 1, link: 'https://s.shopee.sg/4B24ILAku2',
      note: 'A movable station for quick changes.' }
  ];
}

export function ensureSurpriseItem(registry) {
  const items = registry.items;
  let surprise = items.find((i) => i.wildcard) || null;

  if (!surprise) {
    surprise = {
      id: SURPRISE_ID,
      category: 'surprise',
      title: registry.config.surpriseTitle || 'Surprise Us',
      image: DEFAULT_SURPRISE_IMAGE,
      priceSGD: 0,
      needed: 1,
      link: null,
      note: registry.config.surpriseNote || '',
      wildcard: true,
      permanent: true
    };
    items.unshift(surprise);
  }

  surprise.wildcard = true;
  surprise.permanent = true;
  surprise.category = 'surprise';
  surprise.needed = 1;
  surprise.title = registry.config.surpriseTitle || 'Surprise Us';
  surprise.note = registry.config.surpriseNote || '';
  surprise.image = surprise.image || DEFAULT_SURPRISE_IMAGE;
  surprise.priceSGD = 0;

  for (const item of items) {
    if (item !== surprise && item.wildcard) {
      item.wildcard = false;
      item.permanent = false;
      item.category = 'stocking-stuffers';
    }
  }

  return surprise;
}

export function normalizeRegistry(registry, fallbackSlug = 'our-baby') {
  if (!registry || typeof registry !== 'object') registry = {};
  const incoming = registry.config || {};

  registry.slug = cleanSlug(registry.slug) || cleanSlug(fallbackSlug) || 'our-baby';
  registry.createdAt = registry.createdAt || new Date().toISOString();
  registry.updatedAt = registry.updatedAt || registry.createdAt;
  registry.config = { ...defaultConfig(), ...incoming };

  // Migrate pre-flexible registries onto the new fields without clobbering
  // anything the owner has already set.
  if (!incoming.dueDate && incoming.eventDate) registry.config.dueDate = incoming.eventDate;
  if (!incoming.eventLocation && incoming.location) registry.config.eventLocation = incoming.location;
  if (!incoming.eventDate && incoming.dueDate) registry.config.eventDate = incoming.dueDate;
  if (registry.config.dueDate) registry.config.dueDate = String(registry.config.dueDate).slice(0, 10);
  if (!incoming.surpriseNote) {
    const oldWildcard = Array.isArray(registry.items) && registry.items.find((i) => i.wildcard);
    if (oldWildcard?.note) registry.config.surpriseNote = oldWildcard.note;
  }

  if (!Object.hasOwn(MODES, registry.config.mode)) registry.config.mode = 'expecting';
  const legacyThemeColor = LEGACY_THEME_COLORS[incoming.theme];
  if (!isThemeColor(incoming.themeColor)) {
    registry.config.themeColor = legacyThemeColor || DEFAULT_THEME_COLOR;
  }
  registry.config.themeColor = registry.config.themeColor.toLowerCase();
  delete registry.config.theme;
  if (!Object.hasOwn(EVENT_TYPES, registry.config.eventType)) registry.config.eventType = 'baby-shower';
  if (!registry.config.surpriseTitle) registry.config.surpriseTitle = 'Surprise Us';
  if (typeof incoming.genderPredictionsEnabled !== 'boolean') {
    registry.config.genderPredictionsEnabled = incoming.predictionsEnabled === true;
  }
  if (typeof incoming.birthdayPredictionsEnabled !== 'boolean') {
    registry.config.birthdayPredictionsEnabled = incoming.predictionsEnabled === true;
  }
  delete registry.config.predictionsEnabled;
  delete registry.config.paynowUEN;
  registry.config.adminEmail = typeof registry.config.adminEmail === 'string' ? registry.config.adminEmail.trim() : '';
  registry.config.emailNotifications = !!registry.config.emailNotifications;
  if (!Number.isFinite(Number(registry.config.paynowDefaultAmount)) || Number(registry.config.paynowDefaultAmount) < 1) {
    registry.config.paynowDefaultAmount = 10;
  }
  if (typeof incoming.rsvpEnabled !== 'boolean') registry.config.rsvpEnabled = true;
  if (typeof incoming.eventEnabled !== 'boolean') registry.config.eventEnabled = !!incoming.eventDate;
  delete registry.config.giftsEnabled;

  registry.adminPasswordHash = registry.adminPasswordHash
    || registry.config.adminPasswordHash
    || hashPassword(crypto.randomBytes(32).toString('hex'));
  registry.accessPasswordHash = typeof registry.accessPasswordHash === 'string' ? registry.accessPasswordHash : '';
  registry.guestPassword = typeof registry.guestPassword === 'string' ? registry.guestPassword : '';
  delete registry.config.adminPasswordHash;

  registry.items = Array.isArray(registry.items) ? registry.items : [];
  registry.claims = Array.isArray(registry.claims) ? registry.claims : [];
  registry.wishes = Array.isArray(registry.wishes) ? registry.wishes : [];
  registry.rsvps = Array.isArray(registry.rsvps) ? registry.rsvps : [];
  registry.events = Array.isArray(registry.events) ? registry.events : [];
  registry.passwordReset = registry.passwordReset && typeof registry.passwordReset === 'object'
    ? registry.passwordReset
    : null;

  ensureSurpriseItem(registry);
  return registry;
}

export const DEFAULT_SUGGESTED_LIST_ID = 'baby-essentials';
export const SUGGESTED_LIST_SEED_VERSION = 2;

const BABY_ESSENTIALS_V2_IDS = new Set([
  'facecloth-burp-set',
  'silicone-ball-teether',
  'applecrumby-newborn-diapers',
  'rotho-baby-bath-tub'
]);

export function defaultSuggestedLists() {
  return [
    { id: DEFAULT_SUGGESTED_LIST_ID, label: 'Baby essentials', items: seedItems() }
  ];
}

export function normalizeSuggestedLists(meta) {
  if (!meta || typeof meta !== 'object') return defaultMeta();
  if (!Array.isArray(meta.suggestedLists) || !meta.suggestedLists.length) {
    meta.suggestedLists = [{
      id: DEFAULT_SUGGESTED_LIST_ID,
      label: 'Baby essentials',
      items: Array.isArray(meta.suggestedItems) ? meta.suggestedItems : seedItems()
    }];
  }
  const seen = new Set();
  meta.suggestedLists = meta.suggestedLists
    .filter((list) => list && typeof list === 'object')
    .map((list, index) => {
      const fallbackId = index === 0 ? DEFAULT_SUGGESTED_LIST_ID : `registry-list-${index + 1}`;
      let id = String(list.id || fallbackId).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '') || fallbackId;
      while (seen.has(id)) id = `${id}-${index + 1}`;
      seen.add(id);
      return {
        id,
        label: String(list.label || `Registry list ${index + 1}`).trim().slice(0, 80),
        items: Array.isArray(list.items) ? list.items : []
      };
    });
  if (!meta.suggestedLists.length) meta.suggestedLists = defaultSuggestedLists();
  if (!meta.suggestedLists.some((list) => list.id === meta.defaultSuggestedListId)) {
    meta.defaultSuggestedListId = meta.suggestedLists[0].id;
  }
  const seedVersion = Number(meta.suggestedListSeedVersion) || 1;
  if (seedVersion < SUGGESTED_LIST_SEED_VERSION) {
    const babyList = meta.suggestedLists.find((list) => list.id === DEFAULT_SUGGESTED_LIST_ID);
    if (babyList) {
      const existing = new Set((babyList.items || []).map((item) => item.id));
      for (const item of seedItems()) {
        if (BABY_ESSENTIALS_V2_IDS.has(item.id) && !existing.has(item.id)) {
          babyList.items.push({ ...item });
        }
      }
    }
    meta.suggestedListSeedVersion = SUGGESTED_LIST_SEED_VERSION;
  }
  delete meta.suggestedItems;
  return meta;
}

export function defaultMeta() {
  return {
    developerPasswordHash: hashPassword(process.env.DEVELOPER_PASSWORD || DEVELOPER_PASSWORD_DEFAULT),
    suggestedLists: defaultSuggestedLists(),
    defaultSuggestedListId: DEFAULT_SUGGESTED_LIST_ID,
    suggestedListSeedVersion: SUGGESTED_LIST_SEED_VERSION,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

/**
 * Multi-tenant store:
 * { meta: { developerPasswordHash }, registries: { [slug]: { ...registry } } }
 *
 * Older stores were a single registry at { config, items, claims, ... }; they
 * are migrated into one registry named after the parents.
 */
export function normalizeStore(store) {
  if (!store || typeof store !== 'object') store = {};

  if (store.registries && typeof store.registries === 'object' && !Array.isArray(store.registries)) {
    if (!store.meta) store.meta = defaultMeta();
    if (!store.meta.developerPasswordHash) store.meta.developerPasswordHash = defaultMeta().developerPasswordHash;
    normalizeSuggestedLists(store.meta);
    for (const [slug, registry] of Object.entries(store.registries)) {
      store.registries[slug] = normalizeRegistry(registry, slug);
      store.registries[slug].slug = slug;
    }
    return store;
  }

  if (store.config || store.items || store.claims || store.wishes || store.rsvps || store.events) {
    const config = store.config || {};
    const base = slugify(`${config.motherName || ''}-${config.fatherName || ''}`) || 'our-baby';
    const slug = uniqueSlug({}, base);
    const registry = normalizeRegistry({
      slug,
      createdAt: new Date().toISOString(),
      adminPasswordHash: config.adminPasswordHash,
      accessPasswordHash: '',
      config,
      items: store.items || [],
      claims: store.claims || [],
      wishes: store.wishes || [],
      rsvps: store.rsvps || [],
      events: store.events || []
    }, slug);

    const meta = store.meta || defaultMeta();
    normalizeSuggestedLists(meta);
    return {
      meta,
      registries: { [slug]: registry }
    };
  }

  const meta = store.meta || defaultMeta();
  normalizeSuggestedLists(meta);
  return {
    meta,
    registries: {}
  };
}

export function defaultStore() {
  return normalizeStore({ meta: defaultMeta(), registries: {} });
}

export function loadStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    const normalized = normalizeStore(parsed);
    saveStore(normalized);
    return normalized;
  } catch (err) {
    if (err.code === 'ENOENT') {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const store = defaultStore();
      saveStore(store);
      console.log('[store] Created fresh multi-registry store.');
      return store;
    }
    throw new Error(`Failed to read store at ${STORE_PATH}: ${err.message}`);
  }
}

export function saveStore(store) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = STORE_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, STORE_PATH);
}
