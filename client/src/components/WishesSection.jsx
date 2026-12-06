import { useEffect, useState } from 'react';
import { formatDate, showBirthdayPredictions, showGenderPredictions } from '../lib/helpers.js';
import { backdropPanelStyle, hasBackdrop as backdropExists, isLogoBackdrop } from '../lib/backdrops.js';
import WishForm from './WishForm.jsx';

export default function WishesSection({ config, wishes = [], votes = { boy: 0, girl: 0 }, guest, onSubmitted }) {
  const genderOn = showGenderPredictions(config);
  const birthdayOn = showBirthdayPredictions(config);
  const hasBackdrop = backdropExists(config.wishBackdrop);
  const isLogo = isLogoBackdrop(config.wishBackdrop);
  const hasImage = hasBackdrop && !isLogo;
  const panelStyle = hasImage ? backdropPanelStyle(config.wishBackdrop) : undefined;
  const totalVotes = (Number(votes?.boy) || 0) + (Number(votes?.girl) || 0);
  const actionLabel = config.eventEnabled && config.rsvpEnabled ? 'Send a wish & RSVP' : 'Send a wish';
  const [formOpen, setFormOpen] = useState(!hasBackdrop);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setFormOpen(!hasBackdrop);
    setSent(false);
  }, [hasBackdrop]);

  return (
    <section className="wishes-layout-section" id="wishes">
      <div className="wrap wishes-layout">
        <div
          className={`wish-panel ${hasImage ? 'has-photo' : ''} ${isLogo ? 'has-logo' : ''} ${formOpen ? 'form-open' : ''}`}
          style={panelStyle}
        >
          {hasBackdrop && !formOpen ? (
            isLogo ? (
              <div className="wish-logo-cta">
                <img className="wish-logo-backdrop" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
                <button type="button" className="btn-primary" onClick={() => { setSent(false); setFormOpen(true); }}>
                  {actionLabel}
                </button>
              </div>
            ) : (
              <div className="wish-photo-cta">
                <button type="button" className="btn-primary" onClick={() => { setSent(false); setFormOpen(true); }}>
                  {actionLabel}
                </button>
              </div>
            )
          ) : sent && !hasBackdrop ? (
            <div className="wish-inline-sent">
              <h2>Wish sent</h2>
              <p>Thank you for adding a little more love to the collection.</p>
              <button type="button" className="btn-ghost" onClick={() => setSent(false)}>Send another wish</button>
            </div>
          ) : (
            <div className="wish-form-wrap">
              <WishForm
                config={config}
                guest={guest}
                onSubmitted={onSubmitted}
                onSuccess={() => {
                  setSent(true);
                  if (hasBackdrop) setFormOpen(false);
                }}
                onCancel={hasBackdrop ? () => setFormOpen(false) : undefined}
              />
            </div>
          )}
        </div>

        <div className="wishes-left">
          {genderOn && totalVotes > 0 && (
            <div className="team-vote-cards">
              <div className="team-vote-card boy">
                <span>Team Boy</span>
                <strong>{votes.boy || 0}</strong>
              </div>
              <div className="team-vote-card girl">
                <span>Team Girl</span>
                <strong>{votes.girl || 0}</strong>
              </div>
            </div>
          )}

          <div className="wish-feed" aria-label="Wishes submitted">
            {wishes.length ? wishes.map((wish) => (
              <article className="wish-feed-card" key={wish.id || `${wish.name}-${wish.createdAt}`}>
                <p>{wish.message}</p>
                <div className="wish-feed-footer">
                  <span>— {wish.name || 'A little secret'}</span>
                  {wish.createdAt && <time dateTime={wish.createdAt}>{formatDate(wish.createdAt)}</time>}
                </div>
                {((genderOn && wish.vote) || (birthdayOn && wish.predictedBirthday)) && (
                  <div className="wish-badges">
                    {genderOn && wish.vote && (
                      <span className={`wish-badge ${wish.vote}`}>{wish.vote === 'boy' ? 'Team Boy' : 'Team Girl'}</span>
                    )}
                    {birthdayOn && wish.predictedBirthday && (
                      <span className="wish-badge date">Predict Birthday: {formatDate(wish.predictedBirthday)}</span>
                    )}
                  </div>
                )}
              </article>
            )) : (
              <div className="wish-feed-empty">
                <p>No wishes yet. Be the first to send one.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
