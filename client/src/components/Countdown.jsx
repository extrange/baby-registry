import { useEffect, useState } from 'react';
import { countdownTo } from '../lib/helpers.js';

const BOXES = [
  { key: 'days', label: 'days' },
  { key: 'hours', label: 'hours' },
  { key: 'minutes', label: 'mins' }
];

export default function Countdown({ target, label, pastLabel = 'The day has arrived.', compact = false, daysOnly = false }) {
  const [parts, setParts] = useState(() => countdownTo(target));

  useEffect(() => {
    setParts(countdownTo(target));
    const timer = setInterval(() => setParts(countdownTo(target)), 60000);
    return () => clearInterval(timer);
  }, [target]);

  if (!parts) return null;
  if (parts.past) return <span className="countdown-past">{pastLabel}</span>;

  const boxes = daysOnly ? BOXES.slice(0, 1) : BOXES;

  return (
    <div className={`countdown-block ${compact ? 'compact' : ''}`}>
      {label && <span className="countdown-label">{label}</span>}
      <div className={`countdown-row ${daysOnly ? 'days-only' : ''}`}>
        {boxes.map((box) => (
          <div className="cd-box" key={box.key}>
            <span className="cd-num">{parts[box.key]}</span>
            <span className="cd-lab">{box.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
