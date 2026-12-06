import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  UPLOAD_DIR, SERVER_DIR, EVENT_TYPES, seedItems,
  DEFAULT_THEME_COLOR, DEFAULT_SURPRISE_IMAGE, isThemeColor,
  hashPassword, verifyPassword, slugify, uniqueRandomSlug, isValidSlug, normalizeRegistry,
  DEFAULT_SUGGESTED_LIST_ID
} from './store.mjs';
import { runMigrations, pool, ApiError, closePool } from './db.mjs';
import {
  loadRegistryBySlug, getRegistrySlugs, createRegistry,
  mutateRegistry, listAllRegistries, deleteRegistry,
  getSettings, updateDeveloperPassword, loadSuggestedLists, replaceSuggestedLists,
  ensureBootstrap, issueSession, currentSession, clearSessions
} from './repositories.mjs';
import { emailConfigured, sendEmail } from './mailer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(SERVER_DIR, '..', 'client', 'dist');
const SITE_URL = String(process.env.PUBLIC_SITE_URL || 'https://cherishwish.com').replace(/\/+$/, '');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || 'https://cherishwish.com,https://www.cherishwish.com')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.vary('Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '15mb' }));

/* ---------------- helpers ---------------- */

const uid = () => crypto.randomBytes(4).toString('hex');
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const formatMoney = (n) => `S$${round2(n).toFixed(2)}`;
const cleanText = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const isEmail = (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value));
const isDateOnly = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(`${value}T00:00:00+08:00`));

function decodeHtml(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function extractMeta(html) {
  const map = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const attrs = {};
    for (const match of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs[match[1].toLowerCase()] = decodeHtml(match[3] ?? match[4] ?? match[5] ?? '');
    }
    const key = (attrs.property || attrs.name || '').toLowerCase();
    if (key && attrs.content) map[key] = attrs.content;
  }
  return map;
}

function extractProductNodes(html) {
  const nodes = [];
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(decodeHtml(match[1]).trim());
      const values = Array.isArray(parsed) ? parsed : [parsed];
      for (const value of values) {
        if (Array.isArray(value?.['@graph'])) nodes.push(...value['@graph']);
        nodes.push(value);
      }
    } catch { /* ignore malformed JSON-LD */ }
  }
  return nodes;
}

function firstImage(value) {
  if (Array.isArray(value)) return firstImage(value[0]);
  if (value && typeof value === 'object') return value.url || value.contentUrl || null;
  return typeof value === 'string' ? value : null;
}

function productFromHtml(html) {
  const meta = extractMeta(html);
  const nodes = extractProductNodes(html);
  const product = nodes.find((node) => node?.['@type'] === 'Product'
    || (Array.isArray(node?.['@type']) && node['@type'].includes('Product')));
  const offers = Array.isArray(product?.offers) ? product.offers[0] : product?.offers;
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const title = cleanText(
    product?.name || titleTag || meta['og:title'] || meta['twitter:title'],
    180
  )
    .replace(/\s*\|\s*(Shopee Singapore|Mothercare SG|Lazada Singapore)\s*$/i, '')
    .replace(/\s*-\s*Shopee Singapore\s*$/i, '')
    .trim();
  const image = firstImage(meta['og:image'] || meta['twitter:image'] || product?.image) || null;
  const itempropPrice = html.match(/<meta[^>]+itemprop=["']price["'][^>]*content=["']([^"']+)["']/i)?.[1]
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*itemprop=["']price["']/i)?.[1]
    || null;
  const rawPrice = meta['product:price:amount'] || meta['og:price:amount']
    || offers?.lowPrice || offers?.price || offers?.highPrice || itempropPrice || null;
  let price = Number(String(rawPrice ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(price) || price <= 0) {
    const text = decodeHtml(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '));
    const match = text.match(/(?:S\$|SGD\s*|\$)\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
    price = match ? Number(match[1].replace(/,/g, '')) : 0;
  }
  return {
    title,
    image,
    priceSGD: price > 0 ? round2(price) : null
  };
}

function isSafeProductUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host === '0.0.0.0' || host === '::1' || host.endsWith('.local')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

function saveImageDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(/^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=]+)$/i);
  if (!match) return null;
  let buffer;
  try {
    buffer = Buffer.from(match[2], 'base64');
  } catch {
    return null;
  }
  if (!buffer.length || buffer.length > 5 * 1024 * 1024) return null;
  const ext = match[1].toLowerCase() === 'jpeg' ? '.jpg' : `.${match[1].toLowerCase()}`;
  const file = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  try {
    fs.writeFileSync(path.join(UPLOAD_DIR, file), buffer);
    return `/uploads/${file}`;
  } catch {
    return null;
  }
}

function sessionToken(req) {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7) : '';
}

function sessionForRequest(req) {
  return currentSession(sessionToken(req));
}

function getRegistry(req) {
  return loadRegistryBySlug(req.params.slug);
}

function registryTitle(registry) {
  const mother = registry.config.motherName;
  const father = registry.config.fatherName;
  if (mother && father) return `${mother} & ${father}’s Baby`;
  if (mother) return `${mother}’s Baby`;
  if (father) return `${father}’s Baby`;
  return 'Our Cherished One';
}

function suggestedListFor(meta, id) {
  const lists = meta.suggestedLists || [];
  return lists.find((list) => list.id === id)
    || lists.find((list) => list.id === meta.defaultSuggestedListId)
    || lists[0]
    || { id: DEFAULT_SUGGESTED_LIST_ID, label: 'Baby essentials', items: seedItems() };
}

function notifyAdmin(registry, subject, lines) {
  const to = String(registry.config.adminEmail || '').trim();
  if (!to || !registry.config.emailNotifications || !emailConfigured()) return;
  const text = [
    ...lines,
    '',
    `View the registry: ${SITE_URL}/r/${registry.slug}`,
    `Manage the registry: ${SITE_URL}/r/${registry.slug}/admin`,
    '',
    'Cherish Wish'
  ].join('\n');
  void sendEmail({
    to,
    subject: `${subject} · ${registryTitle(registry)}`,
    heading: subject,
    text,
    ctaText: 'Manage registry',
    ctaUrl: `${SITE_URL}/r/${registry.slug}/admin`
  });
}

function safeRegistry(registry) {
  const { adminPasswordHash: _adminHash, accessPasswordHash: _accessHash, guestPassword: _guestPassword, passwordReset: _reset, ...safe } = registry;
  return {
    ...safe,
    hasAdminPassword: !!registry.adminPasswordHash,
    locked: !!registry.accessPasswordHash
  };
}

function registrySummary(registry) {
  const attending = registry.rsvps
    .filter((r) => r.attending === 'yes')
    .reduce((sum, r) => sum + (Number(r.pax) || 0), 0);
  const pendingCash = registry.claims
    .filter((c) => c.path === 'B' && c.status === 'pending')
    .reduce((sum, c) => sum + (Number(c.cashAmount) || 0), 0);
  const wishCount = allWishEntries(registry).filter((w) => w.message).length;

  return {
    slug: registry.slug,
    title: registryTitle(registry),
    createdAt: registry.createdAt,
    updatedAt: registry.updatedAt,
    locked: !!registry.accessPasswordHash,
    config: registry.config,
    counts: {
      items: registry.items.filter((i) => !i.wildcard).length,
      claims: registry.claims.length,
      wishes: wishCount,
      rsvps: registry.rsvps.length,
      attending,
      pendingCash: round2(pendingCash)
    }
  };
}

async function requireDeveloper(req, res, next) {
  try {
    const session = await sessionForRequest(req);
    if (!session || session.kind !== 'developer') {
      return res.status(401).json({ error: 'Developer sign-in required.' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

async function requireTenantAdmin(req, res, next) {
  try {
    const registry = await getRegistry(req);
    if (!registry) return res.status(404).json({ error: 'Registry not found.' });
    const session = await sessionForRequest(req);
    const allowed = session && (
      session.kind === 'developer' ||
      (session.kind === 'admin' && session.slug === registry.slug)
    );
    if (!allowed) return res.status(401).json({ error: 'Registry admin sign-in required.' });
    req.registry = registry;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireRegistryAccess(req, res, next) {
  try {
    const registry = await getRegistry(req);
    if (!registry) return res.status(404).json({ error: 'Registry not found.' });
    req.registry = registry;
    if (!registry.accessPasswordHash) return next();

    const session = await sessionForRequest(req);
    if (session && (
      session.kind === 'developer' ||
      (session.slug === registry.slug && (session.kind === 'visitor' || session.kind === 'admin'))
    )) {
      return next();
    }

    return res.status(401).json({
      error: 'This registry is private. Enter the password to continue.',
      locked: true
    });
  } catch (err) {
    next(err);
  }
}

/* ---------------- registry data helpers ---------------- */

function getItem(registry, id) {
  return registry.items.find((i) => i.id === id);
}

function itemStats(registry, itemId) {
  let claimedUnits = 0;
  let funded = 0;
  let pendingCash = 0;
  for (const c of registry.claims.filter((c) => c.itemId === itemId)) {
    if (c.status === 'released') continue;
    if (c.path === 'A' && c.status !== 'pending') claimedUnits += Number(c.qty) || 0;
    if (c.path === 'B' && c.status !== 'pending') funded += Number(c.cashAmount) || 0;
    if (c.path === 'B' && c.status === 'pending') pendingCash += Number(c.cashAmount) || 0;
  }
  return { claimedUnits, funded, pendingCash };
}

function buildPublicItems(registry) {
  const spoiler = !!registry.config.spoilerMode;
  return registry.items.map((item) => {
    const stats = itemStats(registry, item.id);
    if (item.wildcard) {
      return {
        id: item.id, category: 'surprise', title: item.title, image: item.image || DEFAULT_SURPRISE_IMAGE,
        priceSGD: null, needed: 1, claimedUnits: 0, funded: 0, pendingCash: 0,
        link: null, note: item.note || '', locked: false, wildcard: true, permanent: true
      };
    }
    if (spoiler) {
      return {
        id: item.id, category: item.category, title: 'Surprise!', image: null,
        priceSGD: null, needed: item.needed, claimedUnits: 0, funded: 0, pendingCash: 0,
        link: null, note: 'A surprise. Details unlock after the party.', locked: true
      };
    }
    return {
      id: item.id, category: item.category, title: item.title, image: item.image || null,
      priceSGD: item.priceSGD, needed: item.needed, claimedUnits: stats.claimedUnits,
      funded: round2(stats.funded), pendingCash: round2(stats.pendingCash),
      link: item.link || null, note: item.note || '', locked: false, wildcard: false
    };
  });
}

function allWishEntries(registry) {
  const entries = [];

  for (const w of registry.wishes) {
    if (w.hidden) continue;
    entries.push({
      id: w.id,
      name: w.name || null,
      message: w.message || '',
      vote: w.vote === 'boy' || w.vote === 'girl' ? w.vote : null,
      predictedBirthday: w.predictedBirthday || null,
      createdAt: w.createdAt
    });
  }

  // Backwards compatibility: wishes attached to gift claims in the old app.
  for (const c of registry.claims) {
    if (!c.wish && !c.teamVote) continue;
    entries.push({
      id: `claim-${c.id}`,
      name: c.guestName || null,
      message: cleanText(c.wish, 600),
      vote: c.teamVote === 'boy' || c.teamVote === 'girl' ? c.teamVote : null,
      predictedBirthday: c.predictedBirthday || null,
      createdAt: c.createdAt
    });
  }

  return entries.sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));
}

function buildWishState(registry) {
  const spoiler = !!registry.config.spoilerMode;
  const entries = allWishEntries(registry).map((w) => ({ ...w, name: spoiler ? null : w.name }));
  const gender = { boy: 0, girl: 0 };
  const birthdays = [];
  for (const w of entries) {
    if (w.vote === 'boy' || w.vote === 'girl') gender[w.vote]++;
    if (w.predictedBirthday) birthdays.push({ name: w.name, date: w.predictedBirthday });
  }
  const wallEntries = entries.filter((w) => w.message);
  const predictionEntries = entries.filter((w) => w.vote || w.predictedBirthday);
  return {
    wishes: wallEntries.slice(0, 24),
    predictionEntries: predictionEntries.slice(0, 48),
    predictions: { gender, birthdays: birthdays.slice(0, 12) },
    total: wallEntries.length
  };
}

function buildPublicConfig(registry) {
  const c = registry.config;
  return {
    motherName: c.motherName || '',
    fatherName: c.fatherName || '',
    babyName: c.babyName || '',
    themeColor: isThemeColor(c.themeColor) ? c.themeColor : DEFAULT_THEME_COLOR,
    mode: c.mode === 'born' ? 'born' : 'expecting',
    dueDate: c.dueDate || null,
    birthDate: c.birthDate || null,
    eventEnabled: !!c.eventEnabled,
    eventType: c.eventType,
    eventTypeLabel: EVENT_TYPES[c.eventType] || EVENT_TYPES['baby-shower'],
    eventDate: c.eventDate || null,
    eventLocation: c.eventLocation || '',
    rsvpEnabled: !!c.rsvpEnabled,
    wishHeadline: c.wishHeadline || 'Send your cherished wishes to the baby',
    wishSubline: c.wishSubline || 'Share baby tips, suggestions and blessings!',
    genderPredictionsEnabled: !!(c.genderPredictionsEnabled && c.mode !== 'born'),
    birthdayPredictionsEnabled: !!(c.birthdayPredictionsEnabled && c.mode !== 'born'),
    surpriseTitle: c.surpriseTitle,
    surpriseNote: c.surpriseNote,
    contact: c.contact || null,
    paynowQR: c.paynowQR || null,
    paynowPhone: c.paynowPhone || null,
    paynowDefaultAmount: Number(c.paynowDefaultAmount) || 10,
    wishBackdrop: c.wishBackdrop || null,
    snowfallDefault: c.spoilerMode ? false : c.snowfallDefault !== false,
    spoilerMode: !!c.spoilerMode
  };
}

function pushEvent(registry, text) {
  registry.events.unshift({ id: uid(), text, at: new Date().toISOString() });
  if (registry.events.length > 40) registry.events.length = 40;
}

const CATEGORY_LABELS = {
  sleigh: 'Big-Ticket Gifts',
  'stocking-stuffers': 'Little Essentials',
  'cozy-wear': 'Cozy Wear',
  'playtime': 'Playtime & Gear',
  surprise: 'Surprise'
};

function sanitizeEventText(registry, text) {
  if (!registry.config.spoilerMode) return text;
  return String(text)
    .replace(/“[^”]*”/g, 'a surprise gift')
    .replace(/\d+ pax|\d+ of us/g, 'them')
    .replace(/\b([A-Z][a-z]+(?: [A-Z][a-z]+)?)\b/g, 'Someone');
}

/* ---------------- create + public registry API ---------------- */

app.get('/api/health', asyncRoute(async (req, res) => {
  await pool.query('select 1');
  res.json({ ok: true });
}));

app.get('/api/suggested-lists', asyncRoute(async (req, res) => {
  const { lists, defaultId } = await loadSuggestedLists();
  res.json({
    lists: lists.map((list) => ({
      id: list.id,
      label: list.label,
      count: (list.items || []).length,
      isDefault: list.id === defaultId
    })),
    defaultId
  });
}));

app.get('/api/slug-available', asyncRoute(async (req, res) => {
  const requested = String(req.query.slug || '').toLowerCase();
  if (!isValidSlug(requested)) {
    return res.json({ available: false, reason: 'invalid', slug: requested, suggestion: '' });
  }
  const slugs = await getRegistrySlugs();
  const available = !slugs.includes(requested);
  res.json({
    available,
    slug: requested,
    suggestion: available ? requested : uniqueRandomSlug(Object.fromEntries(slugs.map((slug) => [slug, true])), requested)
  });
}));

app.post('/api/registries', asyncRoute(async (req, res) => {
  const b = req.body || {};
  const motherName = cleanText(b.motherName, 80);
  const fatherName = cleanText(b.fatherName, 80);
  if (!motherName && !fatherName) {
    return res.status(400).json({ error: 'Add at least one parent name.' });
  }

  const mode = b.mode === 'born' ? 'born' : 'expecting';
  const themeColor = isThemeColor(b.themeColor) ? b.themeColor.toLowerCase() : DEFAULT_THEME_COLOR;
  const dueDate = cleanText(b.dueDate, 80).slice(0, 10);
  const birthDate = cleanText(b.birthDate, 40);
  if (mode === 'expecting' && !isDateOnly(dueDate)) {
    return res.status(400).json({ error: 'Add an estimated due date for the countdown.' });
  }
  if (mode === 'born' && !isDateOnly(birthDate)) {
    return res.status(400).json({ error: 'Add a valid birthday.' });
  }

  const eventEnabled = !!b.eventEnabled;
  const eventType = Object.hasOwn(EVENT_TYPES, b.eventType) ? b.eventType : 'baby-shower';
  const eventDate = eventEnabled ? cleanText(b.eventDate, 80) : '';
  if (eventEnabled && !eventDate) {
    return res.status(400).json({ error: 'Add a date for the celebration, or turn the event off.' });
  }

  const adminPassword = String(b.adminPassword || '');
  if (adminPassword.length < 6) {
    return res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
  }
  const accessPassword = String(b.accessPassword || '');
  if (accessPassword && accessPassword.length < 4) {
    return res.status(400).json({ error: 'Guest password must be at least 4 characters.' });
  }

  const requestedSlug = cleanText(b.slug, 60).toLowerCase();
  if (requestedSlug && !isValidSlug(requestedSlug)) {
    return res.status(400).json({ error: 'Registry URLs use 3–60 lowercase letters, numbers or hyphens.' });
  }
  const base = requestedSlug || slugify(`${motherName}-${fatherName}`) || 'our-baby';
  const slugs = await getRegistrySlugs();
  const slug = uniqueRandomSlug(Object.fromEntries(slugs.map((item) => [item, true])), base);
  const template = b.template === 'later' ? 'later' : 'suggested';
  const { lists, defaultId } = await loadSuggestedLists();
  const selectedList = suggestedListFor(
    { suggestedLists: lists, defaultSuggestedListId: defaultId },
    cleanText(b.suggestedListId, 80)
  );
  const items = template === 'suggested'
    ? (selectedList.items || []).map((item) => ({ ...item }))
    : [];
  const backdropRaw = String(b.wishBackdrop || '').trim();
  let wishBackdrop = '';
  if (backdropRaw) {
    if (backdropRaw === 'logo' || backdropRaw === 'none') {
      wishBackdrop = backdropRaw;
    } else if (backdropRaw.startsWith('data:image/')) {
      wishBackdrop = saveImageDataUrl(backdropRaw) || '';
      if (!wishBackdrop) return res.status(400).json({ error: 'Could not save that backdrop image.' });
    } else if (/^(https?:\/\/|\/uploads\/)/i.test(backdropRaw)) {
      wishBackdrop = backdropRaw.slice(0, 2000);
    }
  }

  const config = {
    motherName,
    fatherName,
    babyName: cleanText(b.babyName, 80),
    mode,
    themeColor,
    dueDate: mode === 'expecting' ? dueDate : '',
    birthDate: mode === 'born' ? birthDate : '',
    eventEnabled,
    eventType,
    eventDate,
    eventLocation: eventEnabled ? cleanText(b.eventLocation, 200) : '',
    rsvpEnabled: eventEnabled ? b.rsvpEnabled !== false : false,
    genderPredictionsEnabled: mode !== 'born' && !!b.genderPredictionsEnabled,
    birthdayPredictionsEnabled: mode !== 'born' && !!b.birthdayPredictionsEnabled,
    wishHeadline: 'Send your cherished wishes to the baby',
    wishSubline: 'Share baby tips, suggestions and blessings!',
    surpriseTitle: 'Surprise Us',
    surpriseNote: 'Prefer to choose something yourself? Pick anything you love for the little one — or chip in via PayNow and we’ll do the shopping.',
    suggestedListId: selectedList.id,
    contact: '',
    adminEmail: '',
    emailNotifications: false,
    paynowQR: '',
    paynowPhone: '',
    paynowDefaultAmount: 10,
    wishBackdrop,
    spoilerMode: false,
    snowfallDefault: false
  };

  const registry = normalizeRegistry({
    slug,
    createdAt: new Date().toISOString(),
    adminPasswordHash: hashPassword(adminPassword),
    accessPasswordHash: accessPassword ? hashPassword(accessPassword) : '',
    guestPassword: accessPassword,
    config,
    items,
    claims: [],
    wishes: [],
    rsvps: [],
    events: []
  }, slug);

  try {
    await createRegistry(registry);
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'That registry URL was just taken. Choose another.' });
    }
    throw err;
  }

  res.status(201).json({
    ok: true,
    slug,
    title: registryTitle(registry),
    publicPath: `/r/${slug}`,
    adminPath: `/r/${slug}/admin`,
    adminToken: await issueSession('admin', slug)
  });
}));

app.get('/api/registries/:slug', asyncRoute(async (req, res) => {
  const registry = await getRegistry(req);
  if (!registry) return res.status(404).json({ error: 'Registry not found.' });
  res.json({
    slug: registry.slug,
    title: registryTitle(registry),
    themeColor: isThemeColor(registry.config.themeColor) ? registry.config.themeColor : DEFAULT_THEME_COLOR,
    locked: !!registry.accessPasswordHash,
    mode: registry.config.mode,
    createdAt: registry.createdAt
  });
}));

app.post('/api/registries/:slug/unlock', asyncRoute(async (req, res) => {
  const registry = await getRegistry(req);
  if (!registry) return res.status(404).json({ error: 'Registry not found.' });
  if (!registry.accessPasswordHash) return res.json({ ok: true });

  const password = String(req.body?.password || '');
  if (!verifyPassword(password, registry.accessPasswordHash)) {
    return res.status(401).json({ error: 'That password doesn’t match. Try again.' });
  }
  if (!registry.accessPasswordHash.startsWith('scrypt$')) {
    await mutateRegistry(registry.slug, (draft) => {
      draft.accessPasswordHash = hashPassword(password);
    });
  }
  res.json({ ok: true, token: await issueSession('visitor', registry.slug) });
}));

app.get('/api/registries/:slug/state', requireRegistryAccess, (req, res) => {
  const registry = req.registry;
  const items = buildPublicItems(registry);
  const wishes = buildWishState(registry);

  let claimedValue = 0;
  let neededValue = 0;
  for (const item of registry.items) {
    if (item.wildcard) continue;
    const price = Number(item.priceSGD) || 1;
    neededValue += price * (Number(item.needed) || 1);
    const stats = itemStats(registry, item.id);
    claimedValue += Math.min(price * (Number(item.needed) || 1), price * stats.claimedUnits + stats.funded);
  }
  const percent = neededValue > 0 ? Math.min(100, Math.round((claimedValue / neededValue) * 100)) : 0;

  res.json({
    slug: registry.slug,
    config: buildPublicConfig(registry),
    progress: { percent },
    items,
    wishes: wishes.wishes,
    predictionEntries: wishes.predictionEntries,
    predictions: wishes.predictions,
    wishTotal: wishes.total,
    events: registry.events.slice(0, 8).map((e) => ({ ...e, text: sanitizeEventText(registry, e.text) }))
  });
});

app.post('/api/registries/:slug/wishes', requireRegistryAccess, asyncRoute(async (req, res) => {
  const b = req.body || {};
  const { value: wish, registry } = await mutateRegistry(req.params.slug, (draft) => {
    const message = cleanText(b.message, 600);
    if (message.length < 2) throw new ApiError(400, 'Please write a wish for the baby first.');

    const genderPredictionsOn = !!draft.config.genderPredictionsEnabled && draft.config.mode !== 'born';
    const birthdayPredictionsOn = !!draft.config.birthdayPredictionsEnabled && draft.config.mode !== 'born';
    const vote = genderPredictionsOn && (b.vote === 'boy' || b.vote === 'girl') ? b.vote : null;
    const predictedBirthday = birthdayPredictionsOn && isDateOnly(b.predictedBirthday) ? b.predictedBirthday : null;
    const name = cleanText(b.name, 60) || null;
    const email = cleanText(b.email, 160) || null;
    if (!isEmail(email)) throw new ApiError(400, 'Add a valid email address, or leave it blank.');

    const entry = {
      id: uid(),
      name,
      email,
      message,
      vote,
      predictedBirthday,
      createdAt: new Date().toISOString()
    };
    draft.wishes.push(entry);
    pushEvent(draft, `${name || 'Someone'} sent a wish to the baby${vote ? ` — Team ${vote === 'boy' ? 'Boy' : 'Girl'}` : ''}.`);
    return entry;
  });

  notifyAdmin(registry, 'New wish on the registry', [
    `${wish.name || 'A guest'} sent a wish:`,
    ...(wish.email ? [`Email: ${wish.email}`] : []),
    '',
    wish.message,
    ...(wish.vote ? ['', `Team guess: ${wish.vote === 'boy' ? 'Boy' : 'Girl'}`] : []),
    ...(wish.predictedBirthday ? [`Predicted birthday: ${wish.predictedBirthday}`] : [])
  ]);
  if (wish.email) {
    void sendEmail({
      to: wish.email,
      subject: `Your wish for ${registryTitle(registry)}`,
      heading: 'Your wish has been sent',
      ctaText: 'View registry',
      ctaUrl: `${SITE_URL}/r/${registry.slug}`,
      text: [
        `Thank you for sending a wish${wish.name ? `, ${wish.name}` : ''}.`,
        '',
        wish.message,
        '',
        `View the registry: ${SITE_URL}/r/${registry.slug}`,
        '',
        'Cherish Wish'
      ].join('\n')
    });
  }
  res.status(201).json({ ok: true, wish: { id: wish.id } });
}));

app.post('/api/registries/:slug/rsvp', requireRegistryAccess, asyncRoute(async (req, res) => {
  const { value: rsvp, registry } = await mutateRegistry(req.params.slug, (draft) => {
    if (!draft.config.eventEnabled || !draft.config.rsvpEnabled) {
      throw new ApiError(400, 'RSVP is closed for this celebration.');
    }
    const name = cleanText(req.body?.name, 80);
    if (!name) throw new ApiError(400, 'Please add your name so we know who to expect.');
    const email = cleanText(req.body?.email, 160) || null;
    if (!isEmail(email)) throw new ApiError(400, 'Add a valid email address, or leave it blank.');

    const attending = req.body?.attending === 'no' ? 'no' : 'yes';
    const pax = attending === 'yes'
      ? Math.min(20, Math.max(1, Math.trunc(Number(req.body?.pax) || 1)))
      : 0;
    const note = cleanText(req.body?.note, 300);

    const entry = {
      id: uid(),
      name,
      email,
      attending,
      pax,
      note,
      createdAt: new Date().toISOString()
    };
    draft.rsvps.push(entry);
    pushEvent(draft, attending === 'yes'
      ? `${name} is coming to the celebration${pax > 1 ? ` (${pax} pax)` : ''}!`
      : `${name} can’t make it, but sent love.`);
    return entry;
  });

  notifyAdmin(registry, 'New RSVP', [
    rsvp.attending === 'yes'
      ? `${rsvp.name} is attending${rsvp.pax > 1 ? ` with ${rsvp.pax} people` : ''}.`
      : `${rsvp.name} can’t make it.`,
    ...(rsvp.email ? [`Email: ${rsvp.email}`] : []),
    ...(rsvp.note ? ['', `Note: ${rsvp.note}`] : [])
  ]);
  if (rsvp.email && !req.body?.skipGuestEmail) {
    void sendEmail({
      to: rsvp.email,
      subject: `Your RSVP for ${registryTitle(registry)}`,
      heading: 'Your RSVP is recorded',
      ctaText: 'View registry',
      ctaUrl: `${SITE_URL}/r/${registry.slug}`,
      text: [
        `Thank you for your RSVP${rsvp.name ? `, ${rsvp.name}` : ''}.`,
        '',
        rsvp.attending === 'yes'
          ? `We’ve recorded that you’re attending${rsvp.pax > 1 ? ` with ${rsvp.pax} people` : ''}.`
          : 'We’ve recorded that you can’t make it.',
        ...(rsvp.note ? ['', `Your note: ${rsvp.note}`] : []),
        '',
        `View the registry: ${SITE_URL}/r/${registry.slug}`,
        '',
        'Cherish Wish'
      ].join('\n')
    });
  }
  res.status(201).json({ ok: true, rsvp: { id: rsvp.id } });
}));

app.post('/api/registries/:slug/claim', requireRegistryAccess, asyncRoute(async (req, res) => {
  const b = req.body || {};
  const { value, registry } = await mutateRegistry(req.params.slug, (draft) => {
    const item = draft.items.find((entry) => entry.id === b.itemId);
    if (!item) throw new ApiError(404, 'Gift not found.');

    const pathMode = b.path === 'B' ? 'B' : 'A';
    const name = cleanText(b.guestName, 80) || null;
    const guestEmail = cleanText(b.guestEmail, 160) || null;
    if (!isEmail(guestEmail)) throw new ApiError(400, 'Add a valid email address, or leave it blank.');
    const wish = typeof b.wish === 'string' ? b.wish.trim().slice(0, 500) : '';
    const giftNote = cleanText(b.giftNote, 300);
    const teamVote = b.teamVote === 'boy' || b.teamVote === 'girl' ? b.teamVote : null;
    const stats = itemStats(draft, item.id);
    const remainingUnits = Math.max(0, (Number(item.needed) || 1) - stats.claimedUnits);
    const remainingDollars = item.wildcard
      ? Infinity
      : Math.max(0, round2((Number(item.priceSGD) || 1) * (Number(item.needed) || 1)
        - (Number(item.priceSGD) || 1) * stats.claimedUnits
        - stats.funded));

    let claim;
    if (pathMode === 'A') {
      if (!item.wildcard && (remainingUnits <= 0 || remainingDollars <= 0)) {
        throw new ApiError(409, 'Just gifted — check out another surprise.');
      }
      const qty = item.wildcard ? 1 : Math.max(1, Math.min(Math.trunc(Number(b.qty) || 1), remainingUnits));
      claim = {
        id: uid(), itemId: item.id, itemTitle: item.title, guestName: name, guestEmail, path: 'A', qty, cashAmount: 0,
        buyElsewhere: !!b.buyElsewhere, status: 'approved', wish, giftNote, teamVote,
        createdAt: new Date().toISOString()
      };
    } else {
      const amount = round2(Number(b.cashAmount) || 0);
      const roundedRemaining = Math.max(10, Math.round(remainingDollars / 10) * 10);
      const cashCeiling = item.wildcard
        ? Infinity
        : Math.max(0, Math.max(Math.ceil(remainingDollars), roundedRemaining));
      if (amount <= 0 || cashCeiling <= 0) {
        throw new ApiError(409, 'Fully funded — pick another gift.');
      }
      const capped = Math.max(1, Math.min(amount, cashCeiling));
      claim = {
        id: uid(), itemId: item.id, itemTitle: item.title, guestName: name, guestEmail, path: 'B', qty: 0, cashAmount: capped,
        status: 'approved', wish, giftNote, teamVote,
        createdAt: new Date().toISOString()
      };
    }

    draft.claims.push(claim);
    const spoiler = !!draft.config.spoilerMode;
    if (pathMode === 'A') {
      pushEvent(draft, spoiler ? `${name || 'Someone'} just claimed a gift!` : `${name || 'Someone'} just claimed “${item.title}”!`);
    } else {
      pushEvent(draft, `${name || 'Someone'} sent PayNow for “${spoiler ? 'a gift' : item.title}”.`);
    }
    if (teamVote) pushEvent(draft, `${name || 'Someone'} is Team ${teamVote.toUpperCase()}!`);
    return { claim, itemTitle: item.title };
  });

  const { claim, itemTitle } = value;
  notifyAdmin(registry, claim.path === 'A' ? 'New gift claimed' : 'New PayNow contribution', [
    `${claim.guestName || 'A guest'} ${claim.path === 'A'
      ? `chose ${claim.qty} × ${itemTitle}`
      : `sent ${formatMoney(claim.cashAmount)} for ${itemTitle}`}.`,
    ...(claim.guestEmail ? [`Email: ${claim.guestEmail}`] : []),
    ...(claim.giftNote ? ['', `Gift note: ${claim.giftNote}`] : []),
    ...(claim.wish ? ['', `Wish: ${claim.wish}`] : []),
    ...(claim.teamVote ? ['', `Team guess: ${claim.teamVote === 'boy' ? 'Boy' : 'Girl'}`] : [])
  ]);
  if (claim.guestEmail) {
    void sendEmail({
      to: claim.guestEmail,
      subject: claim.path === 'A' ? `Thank you for gifting ${itemTitle}` : 'Thank you for your contribution',
      heading: claim.path === 'A' ? 'Thank you for your gift' : 'Thank you for your contribution',
      ctaText: 'View registry',
      ctaUrl: `${SITE_URL}/r/${registry.slug}`,
      text: [
        `Thank you${claim.guestName ? `, ${claim.guestName}` : ''}.`,
        '',
        claim.path === 'A'
          ? `Your gift of ${claim.qty} × ${itemTitle} has been recorded for ${registryTitle(registry)}.`
          : `Your PayNow contribution of ${formatMoney(claim.cashAmount)} towards ${itemTitle} has been recorded for ${registryTitle(registry)}.`,
        ...(claim.giftNote ? ['', `Your note: ${claim.giftNote}`] : []),
        '',
        `View the registry: ${SITE_URL}/r/${registry.slug}`,
        '',
        'With love, Cherish Wish'
      ].join('\n')
    });
  }
  res.status(201).json({ ok: true, id: claim.id });
}));

/* ---------------- tenant admin API ---------------- */

app.post('/api/registries/:slug/admin/login', asyncRoute(async (req, res) => {
  const registry = await getRegistry(req);
  if (!registry) return res.status(404).json({ error: 'Registry not found.' });
  const password = String(req.body?.password || '');
  if (!verifyPassword(password, registry.adminPasswordHash)) {
    return res.status(401).json({ error: 'Wrong password — please try again.' });
  }
  if (!registry.adminPasswordHash.startsWith('scrypt$')) {
    await mutateRegistry(registry.slug, (draft) => {
      draft.adminPasswordHash = hashPassword(password);
    });
  }
  res.json({
    ok: true,
    token: await issueSession('admin', registry.slug),
    slug: registry.slug,
    title: registryTitle(registry)
  });
}));

app.post('/api/registries/:slug/admin/forgot-password', asyncRoute(async (req, res) => {
  const existing = await getRegistry(req);
  if (!existing) return res.status(404).json({ error: 'Registry not found.' });
  if (!emailConfigured()) {
    return res.status(503).json({ error: 'Password recovery email is not configured yet.' });
  }
  const email = cleanText(req.body?.email, 160);
  const adminEmail = String(existing.config.adminEmail || '').trim();
  if (!email || !adminEmail || email.toLowerCase() !== adminEmail.toLowerCase()) {
    // Always report success so the form cannot be used to discover admin emails.
    return res.json({ ok: true });
  }

  const token = crypto.randomBytes(24).toString('hex');
  const { value: scheduled, registry } = await mutateRegistry(req.params.slug, (draft) => {
    const currentEmail = String(draft.config.adminEmail || '').trim();
    if (!currentEmail || email.toLowerCase() !== currentEmail.toLowerCase()) return false;
    const lastRequest = Number(draft.passwordReset?.requestedAt) || 0;
    if (Date.now() - lastRequest < 60 * 1000) return false;
    draft.passwordReset = {
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      expiresAt: Date.now() + 60 * 60 * 1000,
      requestedAt: Date.now()
    };
    return true;
  });

  if (scheduled) {
    const resetUrl = `${SITE_URL}/r/${registry.slug}/admin?reset=${token}`;
    await sendEmail({
      to: registry.config.adminEmail,
      subject: 'Reset your Cherish Wish admin password',
      heading: 'Reset your admin password',
      ctaText: 'Reset password',
      ctaUrl: resetUrl,
      text: [
        'A password reset was requested for your Cherish Wish registry.',
        '',
        `Reset your password here: ${resetUrl}`,
        '',
        'This link expires in one hour. If you did not request this, you can ignore this email.'
      ].join('\n')
    });
  }
  res.json({ ok: true });
}));

app.post('/api/registries/:slug/admin/reset-password', asyncRoute(async (req, res) => {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  if (password.length < 6) {
    return res.status(400).json({ error: 'The new admin password must be at least 6 characters.' });
  }
  const { value: slug } = await mutateRegistry(req.params.slug, (draft) => {
    const reset = draft.passwordReset;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    if (!reset?.tokenHash || !reset.expiresAt || reset.expiresAt < Date.now() || reset.tokenHash !== tokenHash) {
      throw new ApiError(400, 'That reset link is invalid or has expired.');
    }
    draft.adminPasswordHash = hashPassword(password);
    draft.passwordReset = null;
    return draft.slug;
  });
  await clearSessions({ kind: 'admin', slug });
  res.json({ ok: true });
}));

app.get('/api/registries/:slug/admin/suggested-items', requireTenantAdmin, asyncRoute(async (req, res) => {
  const { lists, defaultId } = await loadSuggestedLists();
  const list = suggestedListFor(
    { suggestedLists: lists, defaultSuggestedListId: defaultId },
    req.registry.config.suggestedListId
  );
  res.json({ list: { id: list.id, label: list.label }, items: list.items || [] });
}));

app.get('/api/registries/:slug/admin/items', requireTenantAdmin, (req, res) => {
  res.json({ items: req.registry.items });
});

const ITEM_FIELDS = ['title', 'category', 'image', 'priceSGD', 'needed', 'note', 'link'];
const UNIT_PRICE = (n) => {
  const value = Number(n);
  return Number.isFinite(value) && value > 0 ? round2(value) : 0;
};

function cleanItemFields(body) {
  const out = {};
  if (body.title !== undefined) out.title = cleanText(body.title, 120);
  if (body.category !== undefined) {
    const category = String(body.category || '');
    out.category = CATEGORY_LABELS[category] && category !== 'surprise' ? category : 'stocking-stuffers';
  }
  if (body.image !== undefined) out.image = String(body.image || '').trim().slice(0, 2000) || null;
  if (body.priceSGD !== undefined) out.priceSGD = UNIT_PRICE(body.priceSGD);
  if (body.needed !== undefined) out.needed = Math.min(999, Math.max(1, Math.trunc(Number(body.needed) || 1)));
  if (body.note !== undefined) out.note = cleanText(body.note, 500);
  if (body.link !== undefined) out.link = String(body.link || '').trim().slice(0, 2000) || null;
  return out;
}

app.post('/api/registries/:slug/admin/items', requireTenantAdmin, asyncRoute(async (req, res) => {
  const { value: item } = await mutateRegistry(req.params.slug, (draft) => {
    const fields = cleanItemFields(req.body || {});
    if (!fields.title) throw new ApiError(400, 'Title is required.');
    const entry = {
      id: req.body?.id && /^[a-z0-9-]{3,60}$/i.test(req.body.id) ? req.body.id.toLowerCase() : `item-${uid()}`,
      title: fields.title,
      category: fields.category || 'stocking-stuffers',
      image: fields.image || null,
      priceSGD: fields.priceSGD || 0,
      needed: fields.needed || 1,
      note: fields.note || '',
      link: fields.link || null,
      wildcard: false
    };
    if (draft.items.some((row) => row.id === entry.id)) {
      throw new ApiError(400, 'An item with that id already exists.');
    }
    draft.items.push(entry);
    return entry;
  });
  res.status(201).json({ ok: true, item });
}));

app.put('/api/registries/:slug/admin/items/:id', requireTenantAdmin, asyncRoute(async (req, res) => {
  const { value: item } = await mutateRegistry(req.params.slug, (draft) => {
    const entry = draft.items.find((row) => row.id === req.params.id);
    if (!entry) throw new ApiError(404, 'Not found.');
    if (entry.permanent) {
      const b = req.body || {};
      if (b.image !== undefined) entry.image = String(b.image || '').trim().slice(0, 2000) || null;
      return entry;
    }
    const fields = cleanItemFields(req.body || {});
    if (fields.title !== undefined && !fields.title) throw new ApiError(400, 'Title is required.');
    for (const f of ITEM_FIELDS) if (fields[f] !== undefined) entry[f] = fields[f];
    return entry;
  });
  res.json({ ok: true, item });
}));

app.delete('/api/registries/:slug/admin/items', requireTenantAdmin, asyncRoute(async (req, res) => {
  const { value: removed } = await mutateRegistry(req.params.slug, (draft) => {
    const ids = new Set(draft.items.filter((item) => !item.permanent && !item.wildcard).map((item) => item.id));
    draft.items = draft.items.filter((item) => !ids.has(item.id));
    draft.claims = draft.claims.filter((claim) => !ids.has(claim.itemId));
    return ids.size;
  });
  res.json({ ok: true, removed });
}));

app.delete('/api/registries/:slug/admin/items/:id', requireTenantAdmin, asyncRoute(async (req, res) => {
  await mutateRegistry(req.params.slug, (draft) => {
    const entry = draft.items.find((row) => row.id === req.params.id);
    if (!entry) throw new ApiError(404, 'Not found.');
    if (entry.permanent) throw new ApiError(400, 'The permanent Surprise card can’t be deleted.');
    draft.items = draft.items.filter((row) => row.id !== req.params.id);
  });
  res.json({ ok: true });
}));

app.post('/api/registries/:slug/admin/items/reorder', requireTenantAdmin, asyncRoute(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (!ids.length) return res.status(400).json({ error: 'ids array required.' });
  await mutateRegistry(req.params.slug, (draft) => {
    draft.items.sort((a, b) => (ids.indexOf(a.id) === -1 ? 999 : ids.indexOf(a.id)) - (ids.indexOf(b.id) === -1 ? 999 : ids.indexOf(b.id)));
  });
  res.json({ ok: true });
}));

app.get('/api/registries/:slug/admin/claims', requireTenantAdmin, (req, res) => {
  res.json({ claims: [...req.registry.claims].sort((a, b) => a.createdAt > b.createdAt ? -1 : 1) });
});

app.patch('/api/registries/:slug/admin/claims/:id', requireTenantAdmin, asyncRoute(async (req, res) => {
  await mutateRegistry(req.params.slug, (draft) => {
    const claim = draft.claims.find((x) => x.id === req.params.id);
    if (!claim) throw new ApiError(404, 'Not found.');
    const action = req.body?.action || 'none';

    if (action === 'verify') {
      claim.status = 'approved';
    } else if (action === 'release' || action === 'delete') {
      claim.status = 'released';
    } else if (action === 'edit') {
      if ('guestName' in req.body) claim.guestName = cleanText(req.body.guestName, 80) || null;
      if ('note' in req.body) claim.note = cleanText(req.body.note, 300);
    }

    if (action === 'verify') pushEvent(draft, `${claim.guestName || 'Someone'}’s contribution was verified!`);
  });
  res.json({ ok: true });
}));

app.get('/api/registries/:slug/admin/wishes', requireTenantAdmin, (req, res) => {
  res.json({ wishes: [...req.registry.wishes].sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1)) });
});

app.delete('/api/registries/:slug/admin/wishes/:id', requireTenantAdmin, asyncRoute(async (req, res) => {
  await mutateRegistry(req.params.slug, (draft) => {
    const before = draft.wishes.length;
    draft.wishes = draft.wishes.filter((w) => w.id !== req.params.id);
    if (draft.wishes.length === before) throw new ApiError(404, 'Not found.');
  });
  res.json({ ok: true });
}));

app.get('/api/registries/:slug/admin/rsvps', requireTenantAdmin, (req, res) => {
  const rsvps = [...req.registry.rsvps].sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));
  const summary = {
    yes: rsvps.filter((r) => r.attending === 'yes').length,
    no: rsvps.filter((r) => r.attending === 'no').length,
    pax: rsvps.reduce((sum, r) => sum + (r.attending === 'yes' ? Number(r.pax) || 0 : 0), 0),
    total: rsvps.length
  };
  res.json({ rsvps, summary });
});

app.delete('/api/registries/:slug/admin/rsvps/:id', requireTenantAdmin, asyncRoute(async (req, res) => {
  await mutateRegistry(req.params.slug, (draft) => {
    const before = draft.rsvps.length;
    draft.rsvps = draft.rsvps.filter((r) => r.id !== req.params.id);
    if (draft.rsvps.length === before) throw new ApiError(404, 'Not found.');
  });
  res.json({ ok: true });
}));

app.get('/api/registries/:slug/admin/config', requireTenantAdmin, (req, res) => {
  res.json({
    ...req.registry.config,
    accessPasswordSet: !!req.registry.accessPasswordHash,
    guestPassword: req.registry.guestPassword || ''
  });
});

app.put('/api/registries/:slug/admin/config', requireTenantAdmin, asyncRoute(async (req, res) => {
  const b = req.body || {};
  const allowed = [
    'motherName', 'fatherName', 'babyName', 'mode', 'themeColor', 'dueDate', 'birthDate',
    'eventEnabled', 'eventType', 'eventDate', 'eventLocation', 'rsvpEnabled',
    'wishHeadline', 'wishSubline', 'genderPredictionsEnabled', 'birthdayPredictionsEnabled',
    'surpriseTitle', 'surpriseNote', 'location', 'contact', 'paynowQR', 'paynowPhone',
    'adminEmail', 'emailNotifications',
    'paynowDefaultAmount', 'wishBackdrop',
    'snowfallDefault', 'spoilerMode'
  ];

  const { value: flags } = await mutateRegistry(req.params.slug, (registry) => {
    if (b.mode !== undefined && !['expecting', 'born'].includes(b.mode)) {
      throw new ApiError(400, 'Choose expecting or born.');
    }
    if (b.themeColor !== undefined && !isThemeColor(b.themeColor)) {
      throw new ApiError(400, 'Choose a valid colour.');
    }
    if (b.eventType !== undefined && !Object.hasOwn(EVENT_TYPES, b.eventType)) {
      throw new ApiError(400, 'Unknown event type.');
    }
    if ('accessPassword' in b) {
      const pw = String(b.accessPassword || '');
      if (pw && pw.length < 4) throw new ApiError(400, 'Guest password must be at least 4 characters.');
    }
    if ('adminPassword' in b) {
      const pw = String(b.adminPassword || '');
      if (pw.length < 6) throw new ApiError(400, 'New admin password must be at least 6 characters.');
    }
    if (b.adminEmail !== undefined) {
      const email = String(b.adminEmail || '').trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ApiError(400, 'Add a valid admin email address.');
      }
    }

    const textFields = {
      motherName: 80, fatherName: 80, babyName: 80, dueDate: 80, birthDate: 40,
      eventDate: 80, eventLocation: 200, wishHeadline: 120, wishSubline: 240,
      surpriseTitle: 120, surpriseNote: 600, location: 200, contact: 160,
      adminEmail: 160,
      paynowQR: 2000, paynowPhone: 40, wishBackdrop: 2000
    };
    const boolFields = ['eventEnabled', 'rsvpEnabled', 'genderPredictionsEnabled', 'birthdayPredictionsEnabled', 'snowfallDefault', 'spoilerMode', 'emailNotifications'];

    for (const f of allowed) {
      if (b[f] === undefined) continue;
      if (textFields[f]) registry.config[f] = cleanText(b[f], textFields[f]);
      else if (boolFields.includes(f)) registry.config[f] = !!b[f];
      else registry.config[f] = b[f];
    }
    if (b.themeColor !== undefined) registry.config.themeColor = registry.config.themeColor.toLowerCase();
    registry.config.paynowDefaultAmount = Math.max(1, Math.min(10000, Number(registry.config.paynowDefaultAmount) || 10));
    if (registry.config.dueDate) registry.config.dueDate = String(registry.config.dueDate).slice(0, 10);

    registry.config.surpriseTitle = registry.config.surpriseTitle || 'Surprise Us';
    registry.config.wishHeadline = registry.config.wishHeadline || 'Send your cherished wishes to the baby';
    registry.config.wishSubline = registry.config.wishSubline || 'Share baby tips, suggestions and blessings!';
    const surprise = registry.items.find((i) => i.wildcard);
    if (surprise) {
      surprise.title = registry.config.surpriseTitle;
      surprise.note = registry.config.surpriseNote;
    }

    const result = { clearVisitors: false, requireRelogin: false };
    if ('accessPassword' in b) {
      const pw = String(b.accessPassword || '');
      registry.accessPasswordHash = pw ? hashPassword(pw) : '';
      registry.guestPassword = pw;
      result.clearVisitors = true;
    }
    if ('adminPassword' in b) {
      const pw = String(b.adminPassword || '');
      registry.adminPasswordHash = hashPassword(pw);
      result.requireRelogin = true;
    }
    return result;
  });

  if (flags.clearVisitors) await clearSessions({ kind: 'visitor', slug: req.params.slug });
  if (flags.requireRelogin) {
    await clearSessions({ kind: 'admin', slug: req.params.slug });
    return res.json({ ok: true, requireRelogin: true });
  }
  res.json({ ok: true });
}));

app.post('/api/registries/:slug/admin/email-owner', requireTenantAdmin, asyncRoute(async (req, res) => {
  const registry = req.registry;
  const email = cleanText(req.body?.email || registry.config.adminEmail, 160);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Add a valid admin email address.' });
  }
  if (!emailConfigured()) {
    return res.status(503).json({ error: 'Email delivery is not configured on the server yet.' });
  }
  const summary = cleanText(req.body?.summary, 5000);
  const fallback = [
    `${registryTitle(registry)} registry`,
    '',
    `Registry link: ${SITE_URL}/r/${registry.slug}`,
    `Admin link: ${SITE_URL}/r/${registry.slug}/admin`,
    ...(registry.guestPassword ? ['', `Guest password: ${registry.guestPassword}`] : []),
    '',
    'Keep your admin password safe.'
  ].join('\n');
  const sent = await sendEmail({
    to: email,
    subject: 'Your Cherish Wish registry details',
    heading: 'Your registry details',
    ctaText: 'Open registry',
    ctaUrl: `${SITE_URL}/r/${registry.slug}`,
    text: summary || fallback
  });
  if (!sent.sent) return res.status(502).json({ error: 'Could not send that email right now.' });
  res.json({ ok: true });
}));

app.post('/api/registries/:slug/admin/extract-product', requireTenantAdmin, asyncRoute(async (req, res) => {
  const url = cleanText(req.body?.url, 2000);
  if (!isSafeProductUrl(url)) return res.status(400).json({ error: 'Add a valid product URL.' });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-SG,en;q=0.9'
      }
    });
    if (!response.ok) return res.status(422).json({ error: `The product page returned ${response.status}.` });
    const html = (await response.text()).slice(0, 2_000_000);
    const product = productFromHtml(html);
    if (!product.title && !product.priceSGD && !product.image) {
      return res.status(422).json({ error: 'Could not find product details on that page. Fill them in manually.' });
    }
    let image = product.image || '';
    try {
      if (image) image = new URL(image, response.url || url).href;
    } catch { /* keep the original image URL */ }
    res.json({
      ok: true,
      url: response.url || url,
      title: product.title || '',
      image,
      priceSGD: product.priceSGD
    });
  } catch (err) {
    const message = err?.name === 'AbortError'
      ? 'The product page took too long to respond.'
      : 'Could not read that product page. Fill the details in manually.';
    res.status(422).json({ error: message });
  } finally {
    clearTimeout(timer);
  }
}));

app.post('/api/registries/:slug/admin/upload', requireTenantAdmin, (req, res) => {
  const b = req.body || {};
  const data = String(b.data || '');
  if (!data) return res.status(400).json({ error: 'No image data provided.' });
  let buf;
  try { buf = Buffer.from(data.split(',').pop(), 'base64'); } catch { return res.status(400).json({ error: 'Bad base64 payload.' }); }
  if (!buf.length || buf.length > 5 * 1024 * 1024) return res.status(400).json({ error: 'Image must be between 1 byte and 5MB.' });
  const name = (String(b.name || '').toLowerCase().match(/\.(png|jpe?g|webp|gif)$/i) || [])[1] || 'png';
  const ext = { png: '.png', jpg: '.jpg', jpeg: '.jpeg', webp: '.webp', gif: '.gif' }[name.toLowerCase()];
  const file = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  try { fs.writeFileSync(path.join(UPLOAD_DIR, file), buf); } catch { return res.status(500).json({ error: 'Write failed.' }); }
  res.json({ ok: true, url: `/uploads/${file}` });
});

app.get('/api/registries/:slug/admin/export.csv', requireTenantAdmin, (req, res) => {
  const registry = req.registry;
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const c = registry.config;
  const rows = [];
  rows.push(`# ${c.motherName || 'Our'} & ${c.fatherName || 'our'} BABY REGISTRY — EXPORT`);
  rows.push(`# Generated ${new Date().toISOString()} | Registry: /r/${registry.slug} | Mode: ${c.mode} | Event: ${EVENT_TYPES[c.eventType] || c.eventType} | Event date: ${c.eventDate || 'TBC'}`);
  rows.push([]);

  rows.push(['# WISH LIST']);
  rows.push([q('Item'), q('Category'), q('Lowest unit price (SGD)'), q('Needed'), q('Claimed units'), q('Funded SGD'), q('Pending PayNow SGD')]);
  for (const item of registry.items) {
    const stats = itemStats(registry, item.id);
    rows.push([q(item.title), q(CATEGORY_LABELS[item.category] || item.category), q(item.priceSGD), q(item.needed || 1), q(stats.claimedUnits), q(round2(stats.funded)), q(round2(stats.pendingCash))]);
  }

  rows.push([]);
  rows.push(['# CONTRIBUTIONS']);
  rows.push([q('From'), q('Item'), q('Kind'), q('Status'), q('Wish / Guess'), q('Team Vote'), q('Date')]);
  for (const claim of [...registry.claims].sort((a, b) => a.createdAt > b.createdAt ? -1 : 1)) {
    const item = getItem(registry, claim.itemId);
    const kind = claim.path === 'A' ? `Brought ×${claim.qty}` : `PayNow $${Number(claim.cashAmount).toFixed(2)}`;
    rows.push([
      q(claim.guestName || ''), q(item?.title || claim.itemId), q(kind), q(claim.status),
      q(claim.wish || ''), q(claim.teamVote ? (claim.teamVote === 'boy' ? 'Team Boy' : 'Team Girl') : ''),
      q(new Date(claim.createdAt).toLocaleString('en-GB'))
    ]);
  }

  rows.push([]);
  rows.push(['# WISHES']);
  rows.push([q('From'), q('Wish'), q('Team Vote'), q('Birthday guess'), q('Date')]);
  for (const w of allWishEntries(registry)) {
    rows.push([
      q(w.name || ''), q(w.message || ''),
      q(w.vote ? (w.vote === 'boy' ? 'Team Boy' : 'Team Girl') : ''),
      q(w.predictedBirthday || ''),
      q(new Date(w.createdAt).toLocaleString('en-GB'))
    ]);
  }

  rows.push([]);
  rows.push(['# RSVPS']);
  rows.push([q('Name'), q('Attending'), q('Pax'), q('Note'), q('Date')]);
  for (const r of [...registry.rsvps].sort((a, b) => a.createdAt > b.createdAt ? -1 : 1)) {
    rows.push([
      q(r.name), q(r.attending === 'yes' ? 'Yes' : 'No'), q(r.pax || 0), q(r.note || ''),
      q(new Date(r.createdAt).toLocaleString('en-GB'))
    ]);
  }

  res.type('text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${registry.slug}-export.csv"`);
  res.send(rows.join('\n'));
});

/* ---------------- developer API ---------------- */

app.post('/api/developer/login', asyncRoute(async (req, res) => {
  const password = String(req.body?.password || '');
  const settings = await getSettings();
  if (!settings || !verifyPassword(password, settings.developerPasswordHash)) {
    return res.status(401).json({ error: 'Wrong developer password.' });
  }
  if (!settings.developerPasswordHash.startsWith('scrypt$')) {
    await updateDeveloperPassword(hashPassword(password));
  }
  res.json({ ok: true, token: await issueSession('developer') });
}));

app.use('/api/developer', requireDeveloper);

app.get('/api/developer/registries', asyncRoute(async (req, res) => {
  const all = await listAllRegistries();
  const registries = all
    .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1))
    .map(registrySummary);
  const totals = registries.reduce((acc, r) => {
    acc.wishes += r.counts.wishes;
    acc.rsvps += r.counts.rsvps;
    acc.claims += r.counts.claims;
    acc.pendingCash = round2(acc.pendingCash + r.counts.pendingCash);
    return acc;
  }, { registries: registries.length, wishes: 0, rsvps: 0, claims: 0, pendingCash: 0 });

  const giftProgress = all.reduce((acc, registry) => {
    for (const item of registry.items) {
      if (item.wildcard) continue;
      const price = Number(item.priceSGD) || 0;
      const needed = Math.max(1, Number(item.needed) || 1);
      const stats = itemStats(registry, item.id);
      const totalValue = price * needed;
      const coveredValue = Math.min(totalValue, price * stats.claimedUnits + stats.funded);
      acc.totalValue += totalValue;
      acc.coveredValue += coveredValue;
      acc.claimedUnits += stats.claimedUnits;
      acc.totalUnits += needed;
    }
    return acc;
  }, { totalValue: 0, coveredValue: 0, claimedUnits: 0, totalUnits: 0 });

  totals.giftPercent = giftProgress.totalValue > 0
    ? Math.min(100, Math.round((giftProgress.coveredValue / giftProgress.totalValue) * 100))
    : 0;
  totals.claimedUnits = giftProgress.claimedUnits;
  totals.totalUnits = giftProgress.totalUnits;

  totals.giftsTracked = all.reduce((count, registry) => {
    for (const claim of registry.claims) {
      if (claim.status === 'released' || claim.status === 'pending') continue;
      count += claim.path === 'A' ? Math.max(0, Number(claim.qty) || 0) : 1;
    }
    return count;
  }, 0);

  const settings = await getSettings();
  res.json({
    registries,
    totals,
    usesDefaultDeveloperPassword: !!settings && verifyPassword('admin123', settings.developerPasswordHash)
  });
}));

app.get('/api/developer/suggested-lists', asyncRoute(async (req, res) => {
  const { lists, defaultId } = await loadSuggestedLists();
  res.json({ lists, defaultId });
}));

app.put('/api/developer/suggested-lists', asyncRoute(async (req, res) => {
  const incoming = Array.isArray(req.body?.lists) ? req.body.lists : null;
  if (!incoming) return res.status(400).json({ error: 'Send a lists array.' });
  if (!incoming.length) return res.status(400).json({ error: 'Keep at least one standard registry list.' });
  if (incoming.length > 20) return res.status(400).json({ error: 'Keep the number of standard registry lists under 20.' });

  const lists = [];
  const seenListIds = new Set();
  for (const [listIndex, rawList] of incoming.entries()) {
    const rawItems = Array.isArray(rawList?.items) ? rawList.items : [];
    if (rawItems.length > 100) return res.status(400).json({ error: 'Keep each suggested list under 100 items.' });
    const items = [];
    const seenItemIds = new Set();
    for (const raw of rawItems) {
      const fields = cleanItemFields(raw || {});
      if (!fields.title) return res.status(400).json({ error: 'Every suggested item needs a title.' });
      const itemId = cleanText(raw?.id, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '')
        || `suggested-${crypto.randomBytes(4).toString('hex')}`;
      if (seenItemIds.has(itemId)) {
        return res.status(400).json({ error: `Suggested item IDs must be unique within a list (${itemId}).` });
      }
      seenItemIds.add(itemId);
      items.push({
        id: itemId,
        category: fields.category || raw?.category || 'stocking-stuffers',
        title: fields.title,
        image: fields.image || null,
        priceSGD: fields.priceSGD ?? 0,
        needed: fields.needed ?? 1,
        note: fields.note || '',
        link: fields.link || null
      });
    }
    const fallbackId = listIndex === 0 ? DEFAULT_SUGGESTED_LIST_ID : `registry-list-${listIndex + 1}`;
    let id = cleanText(rawList?.id, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-') || fallbackId;
    while (seenListIds.has(id)) id = `${id}-${listIndex + 1}`;
    seenListIds.add(id);
    lists.push({
      id,
      label: cleanText(rawList?.label, 80) || `Registry list ${listIndex + 1}`,
      items
    });
  }

  const defaultId = lists.some((list) => list.id === req.body?.defaultId)
    ? req.body.defaultId
    : lists[0].id;
  const settings = await getSettings();
  await replaceSuggestedLists(lists, defaultId, settings?.suggestedListSeedVersion || 2);
  res.json({ ok: true, lists, defaultId });
}));

app.get('/api/developer/registries/:slug', asyncRoute(async (req, res) => {
  const registry = await getRegistry(req);
  if (!registry) return res.status(404).json({ error: 'Registry not found.' });
  res.json({ registry: safeRegistry(registry), summary: registrySummary(registry) });
}));

app.delete('/api/developer/registries/:slug', asyncRoute(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const removed = await deleteRegistry(slug);
  if (!removed) return res.status(404).json({ error: 'Registry not found.' });
  await clearSessions({ slug });
  res.json({ ok: true });
}));

app.post('/api/developer/registries/:slug/impersonate', asyncRoute(async (req, res) => {
  const registry = await getRegistry(req);
  if (!registry) return res.status(404).json({ error: 'Registry not found.' });
  res.json({ ok: true, token: await issueSession('admin', registry.slug) });
}));

app.put('/api/developer/password', asyncRoute(async (req, res) => {
  const pw = String(req.body?.password || '');
  if (pw.length < 6) return res.status(400).json({ error: 'Developer password must be at least 6 characters.' });
  await updateDeveloperPassword(hashPassword(pw));
  await clearSessions({ kind: 'developer' });
  res.json({ ok: true, requireRelogin: true });
}));

/* ---------------- static SPA ---------------- */

app.use('/uploads', express.static(UPLOAD_DIR));
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, {
    maxAge: '7d',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
    }
  }));
}

app.get(/.*/, (req, res) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return res.status(404).json({ error: 'Not found.' });
  }
  const index = path.join(DIST, 'index.html');
  if (!fs.existsSync(index)) return res.status(503).send('Client not built yet — run `npm run build` in the project root.');
  res.set('Cache-Control', 'no-cache');
  res.sendFile(index);
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, ...err.extra });
  }
  console.error('[api]', err);
  if (req.path.startsWith('/api')) {
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
  res.status(500).send('Something went wrong.');
});

const PORT = Number(process.env.PORT || 3000);

async function start() {
  await runMigrations();
  await ensureBootstrap();
  await new Promise((resolve, reject) => {
    const server = app.listen(PORT, () => {
      console.log(`Cherish Wish API on http://localhost:${PORT}`);
      resolve(server);
    });
    server.on('error', reject);
  });
}

start().catch(async (err) => {
  console.error('[startup]', err);
  try { await closePool(); } catch { /* ignore */ }
  process.exit(1);
});

async function shutdown(signal) {
  console.log(`[shutdown] ${signal}`);
  await closePool();
  process.exit(0);
}

process.on('SIGINT', () => { void shutdown('SIGINT'); });
process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
