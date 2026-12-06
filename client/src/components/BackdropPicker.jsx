import { BACKDROP_OPTIONS } from '../lib/backdrops.js';

export default function BackdropPicker({ id = 'backdrop-file', value = '', onChange, onFile }) {
  const current = value || '';
  const isCustom = !!current && !BACKDROP_OPTIONS.some((option) => option.value === current);

  return (
    <div className="backdrop-picker">
      <div className="backdrop-select-row">
        <select className="select" value={current} onChange={(e) => onChange(e.target.value)}>
          {BACKDROP_OPTIONS.map((option) => (
            <option key={option.id} value={option.value}>{option.label}</option>
          ))}
          {isCustom && <option value={current}>Uploaded photo</option>}
        </select>
        <input type="file" accept="image/*" style={{ display: 'none' }} id={id}
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <label htmlFor={id} className="btn-mini" style={{ cursor: 'pointer', display: 'inline-block' }}>Upload photo</label>
      </div>
    </div>
  );
}
