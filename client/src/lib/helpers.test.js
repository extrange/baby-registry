import { describe, it, expect } from 'vitest';
import {
  isFull, remainingUnits, unitPrice, formatUnitPrice, defaultPayNowAmount,
  countdownTo, ageSince, familyName, eventTypeLabel,
  registryTitle, slugify, isValidSlug,
  showGenderPredictions, showBirthdayPredictions, showPredictions
} from './helpers.js';

const item = (overrides) => ({
  id: 'test-item',
  needed: 3,
  claimedUnits: 0,
  funded: 0,
  priceSGD: 10,
  ...overrides
});

describe('isFull()', () => {
  it('is false for a fresh item', () => {
    expect(isFull(item())).toBe(false);
  });

  it('is true once all units are claimed', () => {
    expect(isFull(item({ claimedUnits: 3 }))).toBe(true);
  });

  it('is true once the estimated value is funded via PayNow', () => {
    expect(isFull(item({ funded: 30 }))).toBe(true);
  });

  it('combines gifted units and PayNow contributions', () => {
    expect(isFull(item({ claimedUnits: 1, funded: 20 }))).toBe(true);
    expect(isFull(item({ claimedUnits: 1, funded: 10 }))).toBe(false);
  });

  it('wildcard/surprise cards never lock out, however many units are claimed', () => {
    expect(isFull(item({ wildcard: true, claimedUnits: 99 }))).toBe(false);
  });
});

describe('remainingUnits()', () => {
  it('returns the full need for a fresh item', () => {
    expect(remainingUnits(item())).toBe(3);
  });

  it('counts down as units are claimed', () => {
    expect(remainingUnits(item({ claimedUnits: 1 }))).toBe(2);
  });

  it('never goes negative', () => {
    expect(remainingUnits(item({ claimedUnits: 5 }))).toBe(0);
  });
});

describe('gift unit value', () => {
  it('shows the lowest unit price in whole dollars', () => {
    expect(unitPrice({ priceSGD: 1.1 })).toBe(1);
    expect(unitPrice({ priceSGD: 2.2 })).toBe(2);
    expect(unitPrice({ priceSGD: 7.64 })).toBe(8);
    expect(unitPrice({ priceSGD: 15.94 })).toBe(16);
    expect(unitPrice({ priceSGD: 0 })).toBe(0);
    expect(formatUnitPrice({ priceSGD: 12.3 })).toBe('$12');
  });
});

describe('PayNow prefill', () => {
  it('prefills the remaining value rounded to the nearest $10', () => {
    expect(defaultPayNowAmount(item())).toBe(30);
    expect(defaultPayNowAmount(item({ funded: 12 }))).toBe(20);
    expect(defaultPayNowAmount(item({ claimedUnits: 1, funded: 12 }))).toBe(10);
    expect(defaultPayNowAmount(item({ funded: 30 }))).toBe(0);
  });

  it('keeps low-priced items at a friendly $10 minimum', () => {
    expect(defaultPayNowAmount({ priceSGD: 1.1, needed: 5 })).toBe(10);
  });

  it('starts the permanent Surprise card at $50', () => {
    expect(defaultPayNowAmount({ wildcard: true })).toBe(50);
  });
});

describe('prediction settings', () => {
  it('shows each question only when enabled and still expecting', () => {
    const config = { mode: 'expecting', genderPredictionsEnabled: true, birthdayPredictionsEnabled: false };
    expect(showGenderPredictions(config)).toBe(true);
    expect(showBirthdayPredictions(config)).toBe(false);
    expect(showPredictions(config)).toBe(true);
    expect(showGenderPredictions({ ...config, mode: 'born' })).toBe(false);
  });
});

describe('countdownTo()', () => {
  const now = Date.parse('2026-12-01T00:00:00+08:00');

  it('splits a future date into days/hours/minutes', () => {
    const result = countdownTo('2026-12-20T17:00:00+08:00', now);
    expect(result.past).toBe(false);
    expect(result.days).toBe(19);
    expect(result.hours).toBe(17);
  });

  it('marks past dates without going negative', () => {
    const result = countdownTo('2026-11-01T00:00:00+08:00', now);
    expect(result.past).toBe(true);
    expect(result.days).toBe(0);
    expect(result.hours).toBe(0);
  });

  it('returns null for an invalid date', () => {
    expect(countdownTo('not-a-date', now)).toBeNull();
  });
});

describe('ageSince()', () => {
  const now = Date.parse('2027-01-10T00:00:00+08:00');

  it('labels a newborn by days and weeks', () => {
    expect(ageSince('2027-01-08', now).label).toBe('2 days old');
    expect(ageSince('2026-12-27', now).label).toBe('2 weeks old');
  });

  it('labels an older baby by months', () => {
    expect(ageSince('2026-08-10', now).label).toBe('5 months old');
  });

  it('handles the birthday itself and invalid dates', () => {
    expect(ageSince('2027-01-10', now).label).toBe('Born today');
    expect(ageSince('not-a-date', now)).toBeNull();
  });
});

describe('family naming', () => {
  it('joins both parents when present', () => {
    expect(familyName({ motherName: 'Aurora', fatherName: 'Elias' })).toBe('Aurora & Elias');
  });

  it('falls back gracefully with one or no names', () => {
    expect(familyName({ motherName: 'Aurora' })).toBe('Aurora');
    expect(familyName({})).toBe('Our');
  });

  it('builds the landing title', () => {
    expect(registryTitle({ motherName: 'Aurora', fatherName: 'Elias' })).toBe('Aurora & Elias’s Baby');
    expect(registryTitle({})).toBe('Our Cherished One');
  });

  it('labels the supported celebration types', () => {
    expect(eventTypeLabel('first-month')).toBe('Baby’s 1st Month');
    expect(eventTypeLabel('nonsense')).toBe('Celebration');
  });
});

describe('registry slugs', () => {
  it('slugifies parent names', () => {
    expect(slugify('Aurora & Elias')).toBe('aurora-elias');
    expect(slugify('  Our Baby!! ')).toBe('our-baby');
  });

  it('validates public URL slugs', () => {
    expect(isValidSlug('aurora-elias')).toBe(true);
    expect(isValidSlug('ab')).toBe(false);
    expect(isValidSlug('admin')).toBe(false);
    expect(isValidSlug('Aurora')).toBe(false);
  });
});
