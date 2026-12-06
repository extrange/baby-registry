import { assetUrl, PUBLIC_SITE_URL } from '../api.js';
import { countdownTo, eventTypeLabel, formatDate, registryTitle } from '../lib/helpers.js';
import { themeStyle } from '../lib/theme.js';
import { backdropPanelStyle, hasBackdrop as backdropExists, isLogoBackdrop } from '../lib/backdrops.js';

const DEFAULT_WISHES = [
  { name: 'Auntie May', message: 'Wishing you a lifetime of giggles and soft little socks.' },
  { name: 'The Tan Family', message: 'May you always feel how loved you are.' }
];

const PREVIEW_GIFTS = [
  {
    title: 'Surprise Us',
    price: null,
    letter: 'S',
    image: 'https://img.magnific.com/free-photo/festive-background-with-gift-box-flowers_169016-50129.jpg?semt=ais_hybrid&w=740&q=80'
  },
  { title: 'Baby Cotton Buds', price: 2, letter: 'C' },
  { title: 'Baby Wipes', price: 12, letter: 'B', gifted: true }
];

export default function RegistryPreview({ form, wishes = DEFAULT_WISHES, variant = 'live', slug = 'your-baby' }) {
  const previewHost = (() => {
    try { return new URL(PUBLIC_SITE_URL).host; } catch { return window.location.host; }
  })();
  const previewForm = {
    ...form,
    motherName: form.motherName?.trim() || 'Mummy',
    fatherName: form.fatherName?.trim() || 'Daddy'
  };
  const title = registryTitle(previewForm);
  const eventLabel = eventTypeLabel(form.eventType);
  const dueCountdown = form.mode === 'expecting' && form.dueDate ? countdownTo(form.dueDate) : null;
  const heroDateText = form.mode === 'born'
    ? (form.birthDate ? `Born on ${formatDate(form.birthDate)}` : 'Born on')
    : form.dueDate
      ? `Due ${formatDate(form.dueDate)}${dueCountdown && !dueCountdown.past ? ` · ${dueCountdown.days} days to go` : ''}`
      : 'A Collection of Cherished Wishes';
  const kicker = form.eventEnabled
    ? eventLabel
    : form.mode === 'born' ? 'Welcome to the world' : 'A little one is on the way';
  const wishlistTitle = form.babyName ? `A Gift for ${form.babyName}` : 'Contribute a Gift';
  const hasBackdrop = backdropExists(form.wishBackdrop);
  const isLogo = isLogoBackdrop(form.wishBackdrop);
  const hasImage = hasBackdrop && !isLogo;
  const sectionStyle = hasImage ? backdropPanelStyle(form.wishBackdrop) : undefined;
  const actionLabel = form.eventEnabled && form.rsvpEnabled ? 'Send a wish & RSVP' : 'Send a wish';

  return (
    <div className={`registry-preview ${variant}`} style={themeStyle(form.themeColor)}>
      <div className="preview-browser">
        <span className="preview-dot" />
        <span className="preview-dot" />
        <span className="preview-dot" />
        <span className="preview-url">{previewHost}/r/{slug}</span>
      </div>

      <div className="preview-page">
        <div className="preview-header">
          <span className="preview-brand">
            <img className="brand-mark brand-mark-small brand-mark-logo" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
            Cherish Wish
          </span>
          <span className="preview-access">{form.privateRegistry ? 'Private' : 'Public'}</span>
        </div>

        <div className="preview-hero">
          <span className="preview-kicker">{kicker}</span>
          <h3>{title}</h3>
          <p>{heroDateText}</p>
          {form.eventEnabled && (
            <span className="preview-event-text">
              {eventLabel}
              {form.eventDate ? ` · ${formatDate(form.eventDate)}` : ' · Date to be confirmed'}
            </span>
          )}
        </div>

        <div className="preview-wishes-layout">
          <div className={`preview-wish-panel ${hasImage ? 'has-photo' : ''} ${isLogo ? 'has-logo' : ''}`} style={sectionStyle}>
            {hasBackdrop ? (
              isLogo ? (
                <div className="preview-logo-cta">
                  <img src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
                  <span className="preview-action primary">{actionLabel}</span>
                </div>
              ) : (
                <div className="preview-photo-cta">
                  <span className="preview-action primary">{actionLabel}</span>
                </div>
              )
            ) : (
              <div className="preview-inline-form">
                <span className="preview-form-close" aria-hidden="true">×</span>
                <div className="preview-form-line">Your wish for the baby</div>
                <div className="preview-form-line short">Your name</div>
                {form.eventEnabled && form.rsvpEnabled && (
                  <div className="preview-rsvp-row"><span>Yes</span><span>No</span></div>
                )}
                <span className="preview-form-btn">Send your wish</span>
              </div>
            )}
          </div>

          <div className="preview-wishes-left">
            {form.genderPredictionsEnabled && form.mode !== 'born' && (
              <div className="preview-team">
                <span>Team guesses</span>
                <div className="preview-team-card boy"><span>Team Boy</span><strong>0</strong></div>
                <div className="preview-team-card girl"><span>Team Girl</span><strong>1</strong></div>
              </div>
            )}
            <div className="preview-wish-scroll">
              {wishes.slice(0, 3).map((wish, index) => (
                <div className="preview-wish" key={`${wish.name}-${index}`}>
                  <p>{wish.message}</p>
                  <span>— {wish.name}</span>
                  {form.birthdayPredictionsEnabled && index === 0 && (
                    <span className="preview-wish-badge">Predict Birthday: 12 Jan 2027</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="preview-gift-section">
          <div className="preview-section-head">
            <h4>{wishlistTitle}</h4>
          </div>
          <p className="preview-gift-sub">
            Your blessings and well wishes are more than enough. However, gifts are always welcome and we are truly grateful.
          </p>
          <div className="preview-gift-grid">
            {PREVIEW_GIFTS.map((gift) => (
              <div className={`preview-gift-card ${gift.gifted ? 'gifted' : ''}`} key={gift.title}>
                <span className="preview-gift-price">
                  {gift.price === null ? 'Any amount' : gift.gifted ? 'Gifted' : `$${gift.price}`}
                </span>
                <div className="preview-gift-media">
                  {gift.image ? <img src={assetUrl(gift.image)} alt="" loading="lazy" /> : gift.letter}
                </div>
                <strong>{gift.title}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
