import { useEffect, useState } from 'react';

const INTERVAL_MS = 4200;

export default function Ticker({ events }) {
  const [idx, setIdx] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!events?.length) return;
    const timer = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setIdx((i) => (i + 1) % events.length);
        setFading(false);
      }, 350);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [events]);

  if (!events?.length) return null;

  return (
    <div className="ticker" role="status" aria-live="polite">
      <div className="ticker-row">
        <p className={`ticker-text ${fading ? 'fading' : ''}`}>{events[idx % events.length].text}</p>
        <span className="ticker-dots" aria-hidden="true">
          {events.slice(0, 6).map((_, i) => (
            <span key={i} className={`ticker-dot ${idx === i ? 'active' : ''}`} />
          ))}
        </span>
      </div>
    </div>
  );
}