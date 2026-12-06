import { useState, useEffect, useMemo } from 'react';
import { tenantApi } from './api.js';
import WishCard from './components/WishCard.jsx';
import WishesSection from './components/WishesSection.jsx';
import GiftModal from './components/GiftModal.jsx';
import ThankYouModal from './components/ThankYouModal.jsx';
import PasswordGate from './components/PasswordGate.jsx';
import { loadGuest, saveGuest } from './lib/guest.js';
import {
  countdownTo, eventTypeLabel, familyName, formatDate, formatDateTime, isFull
} from './lib/helpers.js';
import { DEFAULT_THEME_COLOR, applyThemeColor, clearThemeColor } from './lib/theme.js';

export default function PublicApp({ slug }) {
  const api = useMemo(() => tenantApi(slug), [slug]);
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [locked, setLocked] = useState(false);
  const [gateError, setGateError] = useState('');
  const [gateBusy, setGateBusy] = useState(false);
  const [gift, setGift] = useState(null);
  const [thankYou, setThankYou] = useState(null);
  const [toast, setToast] = useState(null);
  const [guest, setGuest] = useState(() => loadGuest(slug));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const registryMeta = await api.meta();
        if (cancelled) return;
        setMeta(registryMeta);
        if (registryMeta.locked && !api.hasAccess()) {
          setLocked(true);
          return;
        }
        const state = await api.state();
        if (!cancelled) {
          setData(state);
          setLocked(false);
        }
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          api.clearAccess();
          setLocked(true);
        } else setLoadError(err.message);
      }
    })();
    return () => { cancelled = true; };
  }, [api]);

  const unlock = async (password) => {
    setGateBusy(true);
    setGateError('');
    api.clearAccess();
    try {
      await api.unlock(password);
      const state = await api.state();
      setData(state);
      setLocked(false);
    } catch (err) {
      setGateError(err.message || 'That password didn’t work — please try again.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleAuthError = (err) => {
    if (err.status === 401) {
      api.clearAccess();
      setData(null);
      setLocked(true);
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (data) {
      const family = familyName(data.config);
      document.title = family === 'Our'
        ? 'Our Cherished One · Cherish Wish'
        : `${family}’s Baby · Cherish Wish`;
    } else if (meta) {
      document.title = `${meta.title} · Cherish Wish`;
    }
  }, [data, meta]);

  const activeThemeColor = data?.config?.themeColor || meta?.themeColor || DEFAULT_THEME_COLOR;
  useEffect(() => {
    applyThemeColor(document.documentElement, activeThemeColor);
    return () => clearThemeColor(document.documentElement);
  }, [activeThemeColor]);

  const showToast = (text, ms = 4500) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), ms);
  };

  const submitGift = async (payload) => {
    try {
      const itemTitle = gift?.item?.title || '';
      await api.claim(payload);
      setGuest(saveGuest(slug, { name: payload.guestName, email: payload.guestEmail }));
      setData(await api.state());
      setThankYou({ type: payload.path === 'B' ? 'paynow' : 'gift', itemTitle });
    } catch (err) {
      if (!handleAuthError(err)) throw err;
    }
  };

  const submitWish = async (payload) => {
    try {
      await api.wish(payload);
      setGuest(saveGuest(slug, { name: payload.name, email: payload.email }));
      if (payload.rsvp) {
        await api.rsvp({
          name: payload.name,
          email: payload.email,
          attending: payload.rsvp.attending,
          pax: payload.rsvp.pax,
          note: payload.message.slice(0, 300),
          skipGuestEmail: true
        });
      }
      api.state().then(setData).catch(() => { /* keep the success state */ });
    } catch (err) {
      if (!handleAuthError(err)) throw err;
    }
  };

  if (locked) {
    return <PasswordGate meta={meta} onUnlock={unlock} busy={gateBusy} error={gateError} />;
  }

  if (loadError) {
    return (
      <main style={{ textAlign: 'center', padding: '120px 20px' }}>
        <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: 'var(--forest)' }}>Something went wrong while loading…</p>
        <p className="card-note">{loadError}</p>
        <p><a href="/" style={{ color: 'var(--gold-deep)', fontWeight: 700 }}>Create your own registry →</a></p>
      </main>
    );
  }

  if (!data) {
    return (
      <main style={{ textAlign: 'center', padding: '160px 20px' }}>
        <p className="card-note">Loading the collection of wishes…</p>
      </main>
    );
  }

  const { config, progress, items, wishes, predictions } = data;
  const giftItems = items.filter((i) => !i.wildcard);
  const claimed = giftItems.filter((i) => isFull(i));
  const registryItems = [...items].sort((a, b) => {
    if (a.wildcard) return -1;
    if (b.wildcard) return 1;
    const aFull = isFull(a);
    const bFull = isFull(b);
    if (aFull !== bFull) return aFull ? 1 : -1;
    return (Number(a.priceSGD) || 0) - (Number(b.priceSGD) || 0);
  });
  const family = familyName(config);
  const babyTitle = family === 'Our' ? 'Our Cherished One' : `${family}’s Baby`;
  const eventLabel = config.eventTypeLabel || eventTypeLabel(config.eventType);
  const dueCountdown = config.mode === 'expecting' && config.dueDate ? countdownTo(config.dueDate) : null;
  const heroDateText = config.mode === 'born'
    ? (config.birthDate ? `Born on ${formatDate(config.birthDate)}` : 'Born on')
    : config.dueDate
      ? `Due ${formatDate(config.dueDate)}${dueCountdown && !dueCountdown.past ? ` · ${dueCountdown.days} days to go` : ''}`
      : 'A Collection of Cherished Wishes';
  const titleForBaby = config.babyName ? `A Gift for ${config.babyName}` : 'Contribute a Gift';

  const openGift = (item, path) => setGift({ item, path });

  return (
    <>
      <div className="top-strip">
        <span>A registry made of wishes. Public or private. Ready in minutes.</span>
        <a href="/">Create yours</a>
      </div>

      <header className="site-header">
        <div className="header-inner">
          <a href="/" className="brand" style={{ textDecoration: 'none', color: 'inherit' }}>
            <img className="brand-mark brand-mark-logo" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
            Cherish Wish
          </a>
          {meta?.locked && <span className="private-chip">Private</span>}
          <span className="header-spacer" />
          <nav className="landing-nav">
            <a href="/">Create</a>
          </nav>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="hero">
        <div className="wrap">
          <p className="hero-kicker">
            {config.eventEnabled
              ? eventLabel
              : config.mode === 'born' ? 'Welcome to the world, little one' : 'A little one is on the way'}
          </p>
          <h1 className="hero-title">{babyTitle}</h1>
          <p className="hero-title-sub hero-date-line">{heroDateText}</p>

          {config.eventEnabled && (
            <p className="hero-event-line">
              {eventLabel}
              {config.eventDate ? ` · ${formatDateTime(config.eventDate)}` : ' · Date to be confirmed'}
              {config.eventLocation ? ` · ${config.eventLocation}` : ''}
            </p>
          )}
        </div>
      </section>

      <WishesSection
        config={config}
        wishes={wishes}
        votes={predictions.gender}
        guest={guest}
        onSubmitted={submitWish}
      />

      <section className="wishlist-section" id="gifts">
        <div className="wrap">
          <div className="section-heading-row">
            <div>
              <h2 className="grid-headline">{titleForBaby}</h2>
              <p className="section-sub">
                Your blessings and well wishes are more than enough. However, gifts are always welcome and we are truly grateful.
              </p>
            </div>
          </div>

          {giftItems.length > 0 && (
            <div className="progress-section" aria-label="Registry progress">
              <h3 className="progress-headline">{progress.percent}% of the little one’s wishes are on their way.</h3>
              <div className="candy-track">
                <div className="candy-fill" style={{ width: `${Math.min(100, progress.percent)}%` }} />
              </div>
              <p className="progress-sub">{claimed.length} gift{claimed.length === 1 ? '' : 's'} have found little hands.</p>
            </div>
          )}

          {registryItems.length > 0 ? (
            <div id="wishlist-grid" className="grid">
              {registryItems.map((item) => (
                <WishCard
                  key={item.id}
                  item={item}
                  onGift={(giftItem) => {
                    if (isFull(giftItem)) return showToast('This one has already been gifted.');
                    openGift(giftItem, 'A');
                  }}
                />
              ))}
            </div>
          ) : (
            <p className="empty-note">Everything is all wrapped up. Thank you so much.</p>
          )}
        </div>
      </section>

      <footer className="site-footer">
        <div className="wrap">
          <p>
            Created for {family === 'Our' ? 'our' : `${family}’s`} little one.
            <span aria-hidden="true"> · </span>
            <a href={`/r/${encodeURIComponent(slug)}/admin`}>Admin</a>
          </p>
        </div>
      </footer>

      {gift && (
        <GiftModal
          item={gift.item}
          config={config}
          guest={guest}
          initialPath={gift.path}
          onClose={() => setGift(null)}
          onSubmitted={submitGift}
        />
      )}

      {thankYou && (
        <ThankYouModal
          type={thankYou.type}
          itemTitle={thankYou.itemTitle}
          onClose={() => setThankYou(null)}
        />
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
