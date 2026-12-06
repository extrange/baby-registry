import { describe, it, expect } from 'vitest';
import { DEFAULT_THEME_COLOR, isHexColor, paletteFromColor, themeStyle } from './theme.js';

describe('theme colour palette', () => {
  it('accepts six-digit hex colours', () => {
    expect(isHexColor('#b4553f')).toBe(true);
    expect(isHexColor('#B4553F')).toBe(true);
    expect(isHexColor('red')).toBe(false);
    expect(isHexColor('#fff')).toBe(false);
  });

  it('builds a complete single-tone palette from one colour', () => {
    const palette = paletteFromColor(DEFAULT_THEME_COLOR);
    expect(palette['--forest']).toMatch(/^#[0-9a-f]{6}$/);
    expect(palette['--berry']).toMatch(/^#[0-9a-f]{6}$/);
    expect(palette['--cream']).toMatch(/^#[0-9a-f]{6}$/);
    expect(palette['--line']).toMatch(/^rgba\(/);
    expect(palette['--gold']).toMatch(/^#[0-9a-f]{6}$/);
    expect(palette['--sage']).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps every accent in the same colour family', () => {
    const palette = paletteFromColor('#3F6FA0');
    const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const key of ['--forest', '--berry', '--gold', '--sage']) {
      const [r, , b] = channels(palette[key]);
      expect(b).toBeGreaterThan(r);
    }
  });

  it('changes the palette when the chosen colour changes', () => {
    const warm = paletteFromColor('#B4553F');
    const blue = paletteFromColor('#3F6FA0');
    expect(warm['--forest']).not.toBe(blue['--forest']);
    expect(warm['--berry']).not.toBe(blue['--berry']);
  });

  it('falls back to the default colour for invalid input', () => {
    expect(paletteFromColor('not-a-colour')).toEqual(paletteFromColor(DEFAULT_THEME_COLOR));
    expect(themeStyle(null)).toEqual(paletteFromColor(DEFAULT_THEME_COLOR));
  });
});
