import { describe, expect, it } from 'vitest';
import { buildShareMessage } from './share.js';

const baseConfig = {
  motherName: 'Chanel',
  fatherName: 'Nicholas',
  babyName: '',
  mode: 'expecting',
  dueDate: '2026-12-21',
  eventEnabled: true,
  eventType: 'baby-shower',
  eventDate: '2026-12-20T16:48:00+08:00',
  eventLocation: 'The Garden Room'
};

describe('buildShareMessage()', () => {
  it('includes the celebration type, date and venue', () => {
    const message = buildShareMessage(baseConfig, 'https://cherishwish.com/r/chanel-nicholas');
    expect(message).toContain('We’d love to celebrate with you at our Baby Shower on');
    expect(message).toContain('The Garden Room');
    expect(message).toContain('Baby is due on');
  });

  it('reflects changed celebration details immediately', () => {
    const updated = buildShareMessage({
      ...baseConfig,
      eventType: 'first-month',
      eventDate: '2027-01-21T12:00:00+08:00',
      eventLocation: 'Home'
    }, 'https://cherishwish.com/r/chanel-nicholas');

    expect(updated).toContain('at our Baby’s 1st Month');
    expect(updated).toContain('Home');
    expect(updated).not.toContain('The Garden Room');
  });

  it('uses neutral wording for an other celebration', () => {
    const message = buildShareMessage({ ...baseConfig, eventType: 'other' }, 'https://cherishwish.com/r/chanel-nicholas');
    expect(message).toContain('We’d love to celebrate with you on');
    expect(message).not.toContain('at our Celebration');
  });

  it('includes the guest password for private registries', () => {
    const message = buildShareMessage({
      ...baseConfig,
      privateRegistry: true,
      accessPassword: 'baby123'
    }, 'https://cherishwish.com/r/chanel-nicholas');
    expect(message).toContain('Guest password: baby123');
  });
});
