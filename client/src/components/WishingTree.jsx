import { useState } from 'react';
import { formatDate } from '../lib/helpers.js';

function ballClass(entry) {
  if (entry.vote === 'boy') return 'boy';
  if (entry.vote === 'girl') return 'girl';
  return 'gold';
}

/** Display-only prediction board — guesses arrive with wishes from the form above. */
export default function WishingTree({ entries = [], votes = { boy: 0, girl: 0 } }) {
  const [selected, setSelected] = useState(null);
  const guesses = entries.filter((entry) => entry.vote || entry.predictedBirthday);
  const totalVotes = (votes?.boy || 0) + (votes?.girl || 0);
  const boyPct = totalVotes ? Math.round((votes.boy / totalVotes) * 100) : 50;

  return (
    <section className="tree-section" id="predictions">
      <div className="wrap">
        <h2 className="tree-headline">The Prediction Tree</h2>
        <p className="tree-sub">Team guesses and birthday wishes land here the moment a guest sends a wish.</p>

        <div className="tally-bar" role="img" aria-label={`Team Boy ${votes?.boy || 0} votes vs Team Girl ${votes?.girl || 0}`}>
          <div className="tally-side boy" style={{ flex: `calc(${Math.max(boyPct, 8)}% - 2px)` }}>
            Team Boy <span className="count">{votes?.boy || 0}</span>
          </div>
          <div className="tally-side girl" style={{ flex: `calc(${100 - Math.max(boyPct, 8)}% - 2px)` }}>
            Team Girl <span className="count">{votes?.girl || 0}</span>
          </div>
        </div>

        {guesses.length ? (
          <div className="ornament-grid">
            {guesses.map((entry) => (
              <div className="ornament-slot" key={entry.id || `${entry.name}-${entry.createdAt}`}>
                <span className="string-line" aria-hidden="true" />
                <button
                  className={`ornament-ball ${ballClass(entry)}`}
                  onClick={() => setSelected(entry)}
                  aria-label={`Prediction from ${entry.name || 'a little secret'}`}
                >
                  <span className="name-line">{entry.name || 'A little secret'}</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="tree-empty">
            No guesses yet. Send a wish above with your prediction and watch the tree fill up.
          </p>
        )}

        {selected && (
          <div className="ornament-detail">
            <span className="who">{selected.name || 'A little secret'}</span>
            {selected.message && <p style={{ margin: '0 0 8px', lineHeight: 1.5 }}>“{selected.message}”</p>}
            <div style={{ fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.64)' }}>
              {selected.vote ? `Team ${selected.vote === 'boy' ? 'Boy' : 'Girl'}` : 'A wish for the little one'}
              {selected.predictedBirthday ? ` · Birthday guess: ${formatDate(selected.predictedBirthday)}` : ''}
            </div>
            <button type="button" className="tree-close" onClick={() => setSelected(null)}>Close</button>
          </div>
        )}
      </div>
    </section>
  );
}
