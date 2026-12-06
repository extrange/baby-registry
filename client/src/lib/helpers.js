/** Shared helpers for the registry UI. */

export function isFull(item) {
  if (item?.wildcard) return false;
  const needed = Number(item?.needed) || 1;
  const claimedUnits = Number(item?.claimedUnits) || 0;
  const funded = Number(item?.funded) || 0;
  const price = Number(item?.priceSGD) || 1;
  const total = price * Math.max(1, needed);
  const covered = price * claimedUnits + funded;
  return claimedUnits >= needed || covered >= total;
}

export function remainingUnits(item) {
  return Math.max(0, (Number(item?.needed) || 1) - (Number(item?.claimedUnits) || 0));
}

/** The displayed gift value is the lowest unit price, in whole dollars. */
export function unitPrice(item) {
  const value = Number(item?.priceSGD) || 0;
  if (value <= 0) return 0;
  return value < 10 ? Math.max(1, Math.round(value)) : Math.round(value);
}

export function formatUnitPrice(item) {
  const value = unitPrice(item);
  return value ? `$${value}` : '';
}

/** PayNow starts from the remaining estimated value, in whole dollars. */
export function defaultPayNowAmount(item) {
  if (item?.wildcard) return 50;
  const price = Number(item?.priceSGD) || 0;
  const needed = Number(item?.needed) || 1;
  const claimedUnits = Number(item?.claimedUnits) || 0;
  const funded = Number(item?.funded) || 0;
  const remaining = Math.max(0, price * needed - price * claimedUnits - funded);
  return remaining > 0 ? Math.max(10, Math.round(remaining / 10) * 10) : 0;
}

export function formatSGD(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return `$${n.toFixed(2)}`;
}

/** Parse a full ISO instant, or treat a bare YYYY-MM-DD as midnight in SGT. */
function toMs(value) {
  const text = String(value || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return Date.parse(`${text}T00:00:00+08:00`);
  return Date.parse(text);
}

export function formatDate(value, options = {}) {
  if (!value) return '';
  const ms = toMs(value);
  if (Number.isNaN(ms)) return String(value);
  return new Intl.DateTimeFormat('en-SG', {
    day: 'numeric', month: 'short', year: 'numeric',
    timeZone: 'Asia/Singapore',
    ...options
  }).format(new Date(ms));
}

export function formatDateTime(value) {
  return formatDate(value, {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit'
  });
}

export function countdownTo(target, now = Date.now()) {
  const targetMs = toMs(target);
  if (Number.isNaN(targetMs)) return null;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const diff = targetMs - nowMs;
  const totalSeconds = Math.floor(Math.max(0, diff) / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    past: diff <= 0
  };
}

/** Human label for a birthday, e.g. "12 days old", "3 weeks old", "5 months old". */
export function ageSince(birthDate, now = Date.now()) {
  const birthMs = toMs(birthDate);
  if (Number.isNaN(birthMs)) return null;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const ms = nowMs - birthMs;
  if (ms < 0) return null;
  const days = Math.floor(ms / 86400000);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30.4375);

  let label;
  if (days === 0) label = 'Born today';
  else if (days === 1) label = '1 day old';
  else if (days < 14) label = `${days} days old`;
  else if (weeks < 10) label = `${weeks} weeks old`;
  else if (months < 24) label = `${months} month${months === 1 ? '' : 's'} old`;
  else label = `${Math.floor(months / 12)} years old`;

  return { days, weeks, months, label };
}

export const EVENT_TYPE_LABELS = {
  'baby-shower': 'Baby Shower',
  'first-month': "Baby’s 1st Month",
  'hundred-days': 'Baby 100 Days',
  other: 'Celebration'
};

export function eventTypeLabel(type) {
  return EVENT_TYPE_LABELS[type] || EVENT_TYPE_LABELS.other;
}

export function familyName(config) {
  const mother = (config?.motherName || '').trim();
  const father = (config?.fatherName || '').trim();
  if (mother && father) return `${mother} & ${father}`;
  if (mother) return mother;
  if (father) return father;
  return 'Our';
}

export function registryTitle(config) {
  const family = familyName(config);
  return family === 'Our' ? 'Our Cherished One' : `${family}’s Baby`;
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

export function isValidSlug(value) {
  const slug = String(value || '');
  return /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/.test(slug)
    && !RESERVED_SLUGS.has(slug);
}

export function showGenderPredictions(config) {
  return !!config?.genderPredictionsEnabled && config?.mode !== 'born';
}

export function showBirthdayPredictions(config) {
  return !!config?.birthdayPredictionsEnabled && config?.mode !== 'born';
}

export function showPredictions(config) {
  return showGenderPredictions(config) || showBirthdayPredictions(config);
}
