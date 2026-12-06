import { describe, expect, it } from 'vitest';
import { buildEmailHtml } from './mailer.mjs';

describe('buildEmailHtml()', () => {
  it('wraps email copy in branded styling with an optional button', () => {
    const html = buildEmailHtml({
      heading: 'New gift claimed',
      text: 'A guest chose a gift.\nGuest password: baby123',
      ctaText: 'Manage registry',
      ctaUrl: 'https://cherishwish.com/r/example/admin'
    });

    expect(html).toContain('Cherish Wish');
    expect(html).toContain('New gift claimed');
    expect(html).toContain('Guest password: baby123');
    expect(html).toContain('Manage registry');
    expect(html).toContain('https://cherishwish.com/r/example/admin');
  });

  it('escapes untrusted text and links', () => {
    const html = buildEmailHtml({
      heading: 'Test <heading>',
      text: '<script>alert(1)</script>',
      ctaText: 'Open',
      ctaUrl: 'https://example.com/?a=1&b=2'
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a=1&amp;b=2');
  });
});
