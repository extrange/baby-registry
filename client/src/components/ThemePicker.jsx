import { useEffect, useState } from 'react';
import { DEFAULT_THEME_COLOR, isHexColor, themeStyle } from '../lib/theme.js';

export default function ThemePicker({ value, onChange, showSwatches = true, showHint = true }) {
  const color = isHexColor(value) ? value.toLowerCase() : DEFAULT_THEME_COLOR;
  const [draft, setDraft] = useState(color.toUpperCase());

  useEffect(() => {
    setDraft(color.toUpperCase());
  }, [color]);

  const apply = (raw) => {
    const next = String(raw || '').trim().toLowerCase();
    if (!isHexColor(next)) return;
    setDraft(next.toUpperCase());
    onChange(next);
  };

  const typeHex = (raw) => {
    const cleaned = String(raw || '').toUpperCase().replace(/[^#0-9A-F]/g, '').slice(0, 7);
    setDraft(cleaned);
    const candidate = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    if (isHexColor(candidate)) onChange(candidate.toLowerCase());
  };

  return (
    <div className="color-theme-picker">
      <div className="color-theme-input">
        <input
          type="color"
          value={color}
          onInput={(e) => apply(e.currentTarget.value)}
          onChange={(e) => apply(e.target.value)}
          aria-label="Choose theme colour"
        />
        <input
          type="text"
          className="color-theme-hex-input"
          value={draft}
          onChange={(e) => typeHex(e.target.value)}
          onBlur={() => setDraft(color.toUpperCase())}
          aria-label="Theme colour hex code"
          maxLength={7}
          spellCheck={false}
        />
      </div>
      {showSwatches && (
        <div className="color-theme-swatches" style={themeStyle(color)} aria-hidden="true">
          <span style={{ background: 'var(--cream)' }} />
          <span style={{ background: 'var(--gold)' }} />
          <span style={{ background: 'var(--sage)' }} />
          <span style={{ background: 'var(--berry)' }} />
          <span style={{ background: 'var(--forest)' }} />
        </div>
      )}
      {showHint && <p className="field-hint">Pick one colour. We’ll build a single-tone palette around it.</p>}
    </div>
  );
}
