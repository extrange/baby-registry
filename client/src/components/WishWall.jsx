import { useEffect, useState } from 'react';
import { assetUrl } from '../api.js';
import { formatDate, showBirthdayPredictions, showGenderPredictions } from '../lib/helpers.js';

const PAGE_SIZE = 3;

function wishKey(wish, index) {
  return wish.id || `${wish.createdAt || 'wish'}-${index}`;
}

/** Rolling wish carousel with optional team guesses alongside. */
export default function WishWall({ wishes = [], config, total, votes = { boy: 0, girl: 0 }, onSendWish }) {
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
  const totalPages = Math.max(1, Math.ceil(wishes.length / PAGE_SIZE));
  const genderOn = showGenderPredictions(config);
  const birthdayOn = showBirthdayPredictions(config);
  const wishTotal = total ?? wishes.length;
  const newestId = wishes[0]?.id;
  const totalVotes = (Number(votes?.boy) || 0) + (Number(votes?.girl) || 0);
  const boyPct = totalVotes ? Math.round(((Number(votes?.boy) || 0) / totalVotes) * 100) : 50;
  const showTally = genderOn && totalVotes > 0;

  useEffect(() => {
    setPage(0);
  }, [wishes.length, newestId]);

  useEffect(() => {
    if (paused || totalPages <= 1) return undefined;
    const timer = setTimeout(() => {
      setPage((current) => (current + 1) % totalPages);
    }, 5600);
    return () => clearTimeout(timer);
  }, [paused, totalPages, page]);

  const current = page % totalPages;
  const pageWishes = wishes.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  const backdrop = config.wishBackdrop
    ? { '--wish-backdrop': `url("${assetUrl(config.wishBackdrop)}")` }
    : undefined;

  if (!wishes.length) {
    return (
      <section className={`wishes-carousel ${config.wishBackdrop ? 'has-backdrop' : ''}`} id="wishes" style={backdrop}>
        <div className="wish-stage">
          <div className="wish-empty">
            <span className="wish-mark" aria-hidden="true">“</span>
            <h3>Your first cherished wish could live here.</h3>
            <p>Start the collection with a blessing, a baby tip, or a little note for the family.</p>
            <button type="button" className="btn-primary" onClick={onSendWish}>
              Submit your first cherished wish
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`wishes-carousel ${config.wishBackdrop ? 'has-backdrop' : ''}`} id="wishes" style={backdrop}>
      <div className={`wish-stage ${showTally ? 'with-tally' : ''}`}>
        <div className="wish-stage-main">
          <div className="wish-stage-head">
            <span className="wish-stage-kicker">
              Cherished wishes{wishTotal ? ` · ${wishTotal}` : ''}
            </span>
            {totalPages > 1 && (
              <div className="wall-nav">
                <button type="button" aria-label="Previous wishes"
                  onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}>←</button>
                <button type="button" aria-label="Next wishes"
                  onClick={() => setPage((p) => (p + 1) % totalPages)}>→</button>
              </div>
            )}
          </div>

          <div
            className={`wish-wall count-${Math.min(pageWishes.length, 3)}`}
            key={current}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            {pageWishes.map((wish, index) => (
              <article className="wish-card" key={wishKey(wish, index)}>
                <span className="wish-mark" aria-hidden="true">“</span>
                <p className="wish-message">{wish.message}</p>
                <div className="wish-footer">
                  <span className="wish-sign">— {wish.name || 'A little secret'}</span>
                  {wish.createdAt && <time dateTime={wish.createdAt}>{formatDate(wish.createdAt)}</time>}
                </div>
                {((genderOn && wish.vote) || (birthdayOn && wish.predictedBirthday)) && (
                  <div className="wish-badges">
                    {genderOn && wish.vote && (
                      <span className={`wish-badge ${wish.vote}`}>
                        {wish.vote === 'boy' ? 'Team Boy' : 'Team Girl'}
                      </span>
                    )}
                    {birthdayOn && wish.predictedBirthday && (
                      <span className="wish-badge date">Predict Birthday: {formatDate(wish.predictedBirthday)}</span>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="wall-dots" role="tablist" aria-label="Wish pages">
              {Array.from({ length: totalPages }, (_, i) => (
                <button key={i} type="button" role="tab" aria-selected={current === i}
                  className={`wall-dot ${current === i ? 'active' : ''}`}
                  aria-label={`Wish page ${i + 1}`} onClick={() => setPage(i)} />
              ))}
            </div>
          )}
        </div>

        {showTally && (
          <aside className="team-tally" aria-label="Team guesses">
            <span className="team-tally-kicker">Team guesses</span>
            <div className="team-card boy">
              <span>Team Boy</span>
              <strong>{votes.boy || 0}</strong>
              <small>{boyPct}% of guesses</small>
            </div>
            <div className="team-card girl">
              <span>Team Girl</span>
              <strong>{votes.girl || 0}</strong>
              <small>{100 - boyPct}% of guesses</small>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
