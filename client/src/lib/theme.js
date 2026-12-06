export const DEFAULT_THEME_COLOR = '#B4553F';

const THEME_VARS = [
  '--cream', '--cream-deep',
  '--forest', '--forest-soft', '--forest-deep', '--forest-mist',
  '--berry', '--berry-soft', '--berry-deep', '--berry-mist',
  '--gold', '--gold-soft', '--gold-deep', '--gold-mist',
  '--sage', '--sage-mist',
  '--ink', '--muted', '--line', '--line-soft', '--shadow-soft'
];

export function isHexColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  };
}

function rgbToHex(r, g, b) {
  const part = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h / 6) * 360, s: s * 100, l: l * 100 };
}

function hslToRgb(h, s, l) {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  if (sn === 0) {
    const v = ln * 255;
    return { r: v, g: v, b: v };
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const convert = (t) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  return {
    r: convert(hn + 1 / 3) * 255,
    g: convert(hn) * 255,
    b: convert(hn - 1 / 3) * 255
  };
}

function hsl(h, s, l) {
  return rgbToHex(...Object.values(hslToRgb(h, s, l)));
}

function mix(color, base, amount) {
  const a = hexToRgb(color);
  const b = hexToRgb(base);
  return rgbToHex(
    a.r * amount + b.r * (1 - amount),
    a.g * amount + b.g * (1 - amount),
    a.b * amount + b.b * (1 - amount)
  );
}

function alpha(color, opacity) {
  const { r, g, b } = hexToRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export function paletteFromColor(color) {
  const accent = isHexColor(color) ? color.toLowerCase() : DEFAULT_THEME_COLOR;
  const { h, s, l } = rgbToHsl(hexToRgb(accent));
  const sat = clamp(s, 12, 80);
  const accentL = clamp(l, 34, 44);
  const tone = (lightness, saturation) => hsl(h, saturation, lightness);

  const primary = tone(16, Math.min(30, sat * 0.45));
  const primarySoft = tone(27, Math.min(28, sat * 0.42));
  const primaryDeep = tone(11, Math.min(34, sat * 0.5));
  const primaryMist = tone(94, Math.min(26, sat * 0.35));
  const berry = tone(accentL, sat);
  const berrySoft = tone(Math.min(68, accentL + 14), sat * 0.92);
  const berryDeep = tone(Math.max(24, accentL - 16), Math.min(82, sat + 4));
  const berryMist = tone(95, Math.min(42, sat * 0.52));
  const gold = tone(64, Math.min(46, sat * 0.65));
  const goldSoft = tone(74, Math.min(40, sat * 0.55));
  const goldDeep = tone(42, Math.min(52, sat * 0.7));
  const goldMist = tone(95, Math.min(32, sat * 0.35));
  const sage = tone(44, Math.min(30, sat * 0.38));
  const sageMist = tone(93, Math.min(28, sat * 0.3));

  return {
    '--cream': mix(accent, '#FCFAF6', 0.035),
    '--cream-deep': mix(accent, '#F4EFE7', 0.055),
    '--forest': primary,
    '--forest-soft': primarySoft,
    '--forest-deep': primaryDeep,
    '--forest-mist': primaryMist,
    '--berry': berry,
    '--berry-soft': berrySoft,
    '--berry-deep': berryDeep,
    '--berry-mist': berryMist,
    '--gold': gold,
    '--gold-soft': goldSoft,
    '--gold-deep': goldDeep,
    '--gold-mist': goldMist,
    '--sage': sage,
    '--sage-mist': sageMist,
    '--ink': '#2B2925',
    '--muted': mix(sage, '#756E63', 0.4),
    '--line': alpha(primary, 0.14),
    '--line-soft': alpha(primary, 0.08),
    '--shadow-soft': '0 12px 32px rgba(47, 44, 39, 0.07), 0 2px 8px rgba(47, 44, 39, 0.04)'
  };
}

export function themeStyle(color) {
  return paletteFromColor(color);
}

export function applyThemeColor(element, color) {
  if (!element) return;
  const palette = paletteFromColor(color);
  for (const [key, value] of Object.entries(palette)) element.style.setProperty(key, value);
}

export function clearThemeColor(element) {
  if (!element) return;
  for (const key of THEME_VARS) element.style.removeProperty(key);
}
