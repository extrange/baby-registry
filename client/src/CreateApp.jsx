import { useEffect, useState } from 'react';
import { checkSlug, createRegistry, fetchSuggestedLists, PUBLIC_SITE_URL, setAdminTokenForSlug, tenantAdminApi } from './api.js';
import { isValidSlug, slugify } from './lib/helpers.js';
import { DEFAULT_THEME_COLOR } from './lib/theme.js';
import { buildOwnerSummary, buildOwnerSubject } from './lib/share.js';
import { backdropForModeChange, defaultBackdropForMode } from './lib/backdrops.js';
import ThemePicker from './components/ThemePicker.jsx';
import RegistryPreview from './components/RegistryPreview.jsx';
import BackdropPicker from './components/BackdropPicker.jsx';

const EVENT_TYPE_OPTIONS = [
  { value: 'baby-shower', label: 'Baby Shower' },
  { value: 'first-month', label: 'Baby’s 1st Month' },
  { value: 'hundred-days', label: 'Baby 100 Days' },
  { value: 'other', label: 'Other Celebration' }
];

const LIVE_WISHES = [
  { name: 'Auntie May', message: 'Wishing you a lifetime of giggles and soft little socks.' },
  { name: 'The Tan Family', message: 'May you always feel how loved you are.' }
];

const EMPTY_FORM = {
  motherName: '',
  fatherName: '',
  babyName: '',
  slug: '',
  themeColor: DEFAULT_THEME_COLOR,
  wishBackdrop: defaultBackdropForMode('expecting'),
  mode: 'expecting',
  dueDate: '',
  birthDate: '',
  eventEnabled: false,
  eventType: 'baby-shower',
  eventDate: '',
  eventLocation: '',
  rsvpEnabled: true,
  genderPredictionsEnabled: false,
  birthdayPredictionsEnabled: false,
  privateRegistry: false,
  accessPassword: '',
  adminPassword: '',
  adminPasswordConfirm: '',
  template: 'suggested',
  suggestedListId: ''
};

function fromLocalInput(value) {
  if (!value) return '';
  const base = value.length === 16 ? `${value}:00` : value;
  return `${base}+08:00`;
}

const FIELD_FOR_KEY = {
  motherName: 'c-mother',
  fatherName: 'c-father',
  slug: 'c-slug',
  dueDate: 'c-due',
  birthDate: 'c-birth',
  eventDate: 'c-event-date',
  accessPassword: 'c-guest-pw',
  adminPassword: 'c-admin-pw',
  adminPasswordConfirm: 'c-admin-pw2'
};

const validEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

export default function CreateApp() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugCheck, setSlugCheck] = useState({ state: 'idle', suggestion: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [scrollTarget, setScrollTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailStatus, setEmailStatus] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [suggestedLists, setSuggestedLists] = useState([]);
  const [defaultListId, setDefaultListId] = useState('');

  useEffect(() => {
    document.title = 'Cherish Wish — Create a registry';
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSuggestedLists()
      .then((res) => {
        if (cancelled) return;
        const lists = Array.isArray(res.lists) ? res.lists : [];
        setSuggestedLists(lists);
        setDefaultListId(res.defaultId || lists[0]?.id || '');
        setForm((current) => ({
          ...current,
          suggestedListId: current.suggestedListId || res.defaultId || lists[0]?.id || ''
        }));
      })
      .catch(() => { /* keep the default list fallback */ });
    return () => { cancelled = true; };
  }, []);

  const previewSlug = form.slug || slugify(`${form.motherName}-${form.fatherName}`) || 'your-baby';
  const slugFormatOk = isValidSlug(previewSlug);

  useEffect(() => {
    if (!slugFormatOk) {
      setSlugCheck({ state: 'invalid', suggestion: '', slug: previewSlug });
      return undefined;
    }
    let cancelled = false;
    setSlugCheck({ state: 'checking', suggestion: '', slug: previewSlug });
    const timer = setTimeout(async () => {
      try {
        const res = await checkSlug(previewSlug);
        if (!cancelled) {
          setSlugCheck({
            state: res.available ? 'available' : 'taken',
            suggestion: res.suggestion || '',
            slug: previewSlug
          });
        }
      } catch {
        if (!cancelled) setSlugCheck({ state: 'unknown', suggestion: '', slug: previewSlug });
      }
    }, 450);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [previewSlug, slugFormatOk]);

  useEffect(() => {
    if (!scrollTarget) return;
    const target = document.getElementById(scrollTarget);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof target.focus === 'function') target.focus({ preventScroll: true });
    }
    setScrollTarget('');
  }, [scrollTarget]);

  const clearError = (id) => {
    setFieldErrors((current) => {
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const setField = (key, value) => {
    const fieldId = FIELD_FOR_KEY[key];
    if (fieldId) clearError(fieldId);
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (!slugTouched && (key === 'motherName' || key === 'fatherName')) {
        next.slug = slugify(`${next.motherName}-${next.fatherName}`) || 'our-baby';
      }
      if (key === 'privateRegistry' && !value) next.accessPassword = '';
      if (key === 'mode' && value === 'born') {
        next.genderPredictionsEnabled = false;
        next.birthdayPredictionsEnabled = false;
      }
      if (key === 'mode') {
        next.wishBackdrop = backdropForModeChange(prev.wishBackdrop, prev.mode, value);
      }
      return next;
    });
  };

  const setSlug = (value) => {
    setSlugTouched(true);
    clearError('c-slug');
    setForm((prev) => ({ ...prev, slug: value.toLowerCase().replace(/[^a-z0-9-]/g, '') }));
  };

  const failFields = (errors, message = 'Please complete the highlighted fields.') => {
    setFieldErrors(errors);
    setError(message);
    const first = Object.keys(errors)[0];
    if (first) setScrollTarget(first);
  };

  const sendCopy = async (message) => {
    setEmailError('');
    setEmailStatus('');
    if (!validEmail(email)) return setEmailError('Enter a valid email address.');
    if (!created) return undefined;
    const address = email.trim();
    setEmailSaving(true);
    try {
      const adminApi = tenantAdminApi(created.slug);
      await adminApi.put('/config', {
        adminEmail: address,
        emailNotifications: notifyEmail
      });
      try {
        await adminApi.post('/email-owner', { email: address, summary: message });
        setEmailStatus(`A copy is on its way to ${address}.`);
      } catch (err) {
        if (err.status === 503 || err.status === 502) {
          const subject = buildOwnerSubject();
          window.location.href = `mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
          setEmailStatus('Saved. Opening your mail app to send the copy.');
        } else {
          throw err;
        }
      }
    } catch (err) {
      setEmailError(err.message || 'Could not save your email right now.');
    } finally {
      setEmailSaving(false);
    }
  };

  const uploadBackdrop = async (file) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) return setError('Choose an image file for the wishes backdrop.');
    if (file.size > 5 * 1024 * 1024) return setError('The backdrop image must be under 5MB.');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setField('wishBackdrop', dataUrl);
    } catch {
      setError('Could not read that image. Please try another file.');
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const errors = {};
    let message = '';
    const addError = (id, text) => {
      errors[id] = true;
      if (!message) message = text;
    };

    if (!form.motherName.trim() && !form.fatherName.trim()) {
      addError('c-mother', 'Add your name to continue.');
      addError('c-father', 'Add your name to continue.');
    }
    if (!slugFormatOk) addError('c-slug', 'Registry URLs use 3–60 lowercase letters, numbers or hyphens.');
    if (form.mode === 'expecting' && !form.dueDate) addError('c-due', 'Add an estimated due date, or choose “Baby just born”.');
    if (form.mode === 'born' && !form.birthDate) addError('c-birth', 'Add the baby’s birthday.');
    if (form.eventEnabled && !form.eventDate) addError('c-event-date', 'Add a date for the celebration, or turn the event off.');
    if (form.privateRegistry && form.accessPassword.length < 4) addError('c-guest-pw', 'Add a guest password of at least 4 characters, or uncheck the private registry option.');
    if (form.adminPassword.length < 6) addError('c-admin-pw', 'Admin password must be at least 6 characters.');
    if (form.adminPassword !== form.adminPasswordConfirm) addError('c-admin-pw2', 'The admin passwords don’t match.');

    if (Object.keys(errors).length) {
      return failFields(errors, message);
    }

    let liveSlug = slugCheck;
    if (liveSlug.state !== 'available' || liveSlug.slug !== previewSlug) {
      try {
        const res = await checkSlug(previewSlug);
        liveSlug = { state: res.available ? 'available' : 'taken', suggestion: res.suggestion || '', slug: previewSlug };
        setSlugCheck(liveSlug);
      } catch { /* submit anyway — the server will pick a safe slug */ }
    }
    if (liveSlug.state === 'taken') {
      return failFields({ 'c-slug': true }, `That registry URL is already taken. Try ${liveSlug.suggestion || 'a different URL'}.`);
    }

    setBusy(true);
    try {
      const res = await createRegistry({
        ...form,
        slug: previewSlug,
        accessPassword: form.privateRegistry ? form.accessPassword : '',
        dueDate: form.mode === 'expecting' ? form.dueDate : '',
        birthDate: form.mode === 'born' ? form.birthDate : '',
        eventDate: form.eventEnabled ? fromLocalInput(form.eventDate) : '',
        rsvpEnabled: form.eventEnabled ? form.rsvpEnabled : false
      });
      if (res.adminToken) setAdminTokenForSlug(res.slug, res.adminToken);
      setCreated(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const inputClass = (id) => `input${fieldErrors[id] ? ' input-error' : ''}`;

  if (created) {
    const site = PUBLIC_SITE_URL || window.location.origin;
    const publicUrl = `${site}${created.publicPath}`;
    const adminUrl = `${site}${created.adminPath}`;
    const ownerSummary = buildOwnerSummary(form, publicUrl, adminUrl);

    return (
      <div className="create-page">
        <div className="top-strip">
          <span>A registry made of wishes. Public or private. Ready in minutes.</span>
        </div>
        <header className="site-header">
          <div className="header-inner">
            <a href="/" className="brand" style={{ textDecoration: 'none', color: 'inherit' }}>
              <img className="brand-mark brand-mark-logo" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
              Cherish Wish
            </a>
          </div>
        </header>
        <main className="create-success wrap">
          <p className="hero-kicker">Registry created</p>
          <h1>Congrats! You have created your registry.</h1>
          <p className="section-sub">{created.title}</p>

          <div className="create-note">
            <strong>A few more things to finalise:</strong> add your registry items, add PayNow details if you’d like to share them,
            and make any final tweaks — all before you share your registry link with friends and family.
          </div>

          <div className="success-block">
            <h2>Save your registry details</h2>
            <p className="field-hint">
              <strong>Remember your admin password.</strong> {form.privateRegistry
                ? 'Guests will need the guest password you set to open the registry.'
                : 'This registry is public, so anyone with the link can view it.'}
            </p>
            <textarea className="textarea success-share-text" readOnly value={ownerSummary} rows={10} />

            <div className="success-email-block">
              <label className="field-label" htmlFor="success-email">Your admin email</label>
              <div className="success-email-row">
                <input id="success-email" type="email" className="input" placeholder="you@example.com" value={email}
                  onChange={(e) => setEmail(e.target.value)} />
                <button type="button" className="btn-primary success-email-button" onClick={() => sendCopy(ownerSummary)} disabled={emailSaving}>
                  {emailSaving ? 'Saving…' : 'Email me a copy'}
                </button>
              </div>
              <label className="check-row" style={{ marginTop: 10 }}>
                <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} />
                <span>Email me when someone sends a wish, RSVP or gift</span>
              </label>
              <p className="field-hint">We’ll save this address for future registry notifications. You can change it later in Settings.</p>
              {emailStatus && <p className="admin-success" style={{ margin: '8px 0 0' }}>{emailStatus}</p>}
              {emailError && <div className="admin-error" style={{ marginTop: 8 }}>{emailError}</div>}
            </div>
          </div>

          <div className="success-next">
            <a className="btn-primary" href={publicUrl}>View registry site</a>
            <a className="btn-ghost" href={`${adminUrl}?tab=items`}>Manage / add registry items</a>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="create-page">
      <div className="top-strip">
        <span>A registry made of wishes. Public or private. Ready in minutes.</span>
        <a href="#create">Create yours</a>
      </div>
      <header className="site-header">
        <div className="header-inner">
          <a href="/" className="brand" style={{ textDecoration: 'none', color: 'inherit' }}>
            <img className="brand-mark brand-mark-logo" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
            Cherish Wish
          </a>
          <span className="header-spacer" />
          <nav className="landing-nav">
            <a href="#create">Create</a>
          </nav>
        </div>
      </header>

      <section className="landing-hero">
        <div className="wrap">
          <p className="hero-kicker">A registry made of wishes</p>
          <h1>A beautiful place for every wish, guest and gift.</h1>
          <p className="landing-hero-sub">
            Create a public or private registry page for a baby shower or a newborn.
            Collect cherished wishes and keep every detail in one beautiful place.
          </p>
          <div className="hero-actions">
            <a className="btn-primary hero-cta" href="#create">Create your registry</a>
          </div>
        </div>
      </section>

      <section className="tracking-section" id="tracking">
        <div className="wrap tracking-layout">
          <div className="tracking-copy">
            <p className="hero-kicker">The part that makes it easy</p>
            <h2>Know exactly what’s been gifted, and what’s still needed.</h2>
            <p>
              Every gifted item and PayNow contribution is tracked in one place. See who
              gifted what, tick items off as they arrive, and use the funds to buy
              anything still left on the registry.
            </p>
          </div>
          <div className="tracking-cards">
            <div className="tracking-card">
              <span className="tracking-number">01</span>
              <strong>Gifted items</strong>
              <p>See what each guest has chosen and who it came from.</p>
            </div>
            <div className="tracking-card">
              <span className="tracking-number">02</span>
              <strong>Remaining items</strong>
              <p>Know exactly what’s still needed at a glance.</p>
            </div>
            <div className="tracking-card">
              <span className="tracking-number">03</span>
              <strong>PayNow funds</strong>
              <p>Use contributions to complete the rest of the registry.</p>
            </div>
          </div>
        </div>
      </section>

      <main className="create-main wrap" id="create">
        <div className="section-heading-row">
          <div>
            <h2 className="section-headline">Build your registry</h2>
            <p className="section-sub">Watch the live preview change as you choose names, dates, an event and a colour.</p>
          </div>
        </div>

        <div className="create-layout">
          <form className="create-card" onSubmit={submit}>
            {error && <div className="admin-error">{error}</div>}

            <section className="create-section">
              <h2>1. The family</h2>
              <div className="form-grid">
                <div><label className="field-label" htmlFor="c-mother">Your name</label><input id="c-mother" className={inputClass('c-mother')} value={form.motherName} onChange={(e) => setField('motherName', e.target.value)} placeholder="e.g. Aurora" aria-invalid={!!fieldErrors['c-mother']} /></div>
                <div><label className="field-label" htmlFor="c-father">Partner’s name (optional)</label><input id="c-father" className={inputClass('c-father')} value={form.fatherName} onChange={(e) => setField('fatherName', e.target.value)} placeholder="e.g. Elias" aria-invalid={!!fieldErrors['c-father']} /></div>
                <div><label className="field-label" htmlFor="c-baby">Baby’s name (optional)</label><input id="c-baby" className="input" value={form.babyName} onChange={(e) => setField('babyName', e.target.value)} placeholder="Used in the baby registry heading" /></div>
              </div>

              <label className="field-label" htmlFor="c-slug">Registry URL</label>
              <div className={`url-preview ${fieldErrors['c-slug'] ? 'input-error' : ''}`}>
                <span>{PUBLIC_SITE_URL || window.location.origin}/r/</span>
                <input id="c-slug" value={form.slug} onChange={(e) => setSlug(e.target.value)} placeholder="aurora-elias" aria-invalid={!!fieldErrors['c-slug']} />
              </div>
              <div className="slug-status">
                {!slugFormatOk ? (
                  <p className="field-hint field-hint-error">Use 3–60 lowercase letters, numbers or hyphens.</p>
                ) : slugCheck.state === 'checking' ? (
                  <p className="field-hint">Checking whether /r/{previewSlug} is available…</p>
                ) : slugCheck.state === 'taken' ? (
                  <p className="field-hint field-hint-error">
                    /r/{previewSlug} is already taken.{' '}
                    {slugCheck.suggestion && (
                      <button type="button" className="slug-suggestion" onClick={() => setSlug(slugCheck.suggestion)}>
                        Use /r/{slugCheck.suggestion}
                      </button>
                    )}
                  </p>
                ) : slugCheck.state === 'available' ? (
                  <p className="field-hint field-hint-ok">Available — your registry will live at /r/{previewSlug}.</p>
                ) : (
                  <p className="field-hint">We’ll confirm the URL when you submit.</p>
                )}
              </div>
            </section>

            <section className="create-section">
              <h2>2. Where are you in the story?</h2>
              <div className="radio-row">
                <button type="button" className={`radio-card ${form.mode === 'expecting' ? 'active' : ''}`}
                  aria-pressed={form.mode === 'expecting'} onClick={() => setField('mode', 'expecting')}>
                  Baby shower · expecting
                </button>
                <button type="button" className={`radio-card ${form.mode === 'born' ? 'active' : ''}`}
                  aria-pressed={form.mode === 'born'} onClick={() => setField('mode', 'born')}>
                  Baby just born
                </button>
              </div>

              {form.mode === 'expecting' ? (
                <div className="form-grid" style={{ marginTop: 12 }}>
                  <div>
                    <label className="field-label" htmlFor="c-due">Estimated due date</label>
                    <input id="c-due" type="date" className={inputClass('c-due')} value={form.dueDate} onChange={(e) => setField('dueDate', e.target.value)} aria-invalid={!!fieldErrors['c-due']} />
                    <p className="field-hint">Powers the countdown to baby on the landing page.</p>
                  </div>
                </div>
              ) : (
                <div className="form-grid" style={{ marginTop: 12 }}>
                  <div>
                    <label className="field-label" htmlFor="c-birth">Baby’s birthday</label>
                    <input id="c-birth" type="date" className={inputClass('c-birth')} value={form.birthDate} onChange={(e) => setField('birthDate', e.target.value)} aria-invalid={!!fieldErrors['c-birth']} />
                    <p className="field-hint">Shows “born on” and the baby’s age instead of a countdown.</p>
                  </div>
                </div>
              )}

              <label className="check-row" style={{ marginTop: 14 }}>
                <input type="checkbox" checked={form.eventEnabled} onChange={(e) => setField('eventEnabled', e.target.checked)} />
                <span>We’re having a celebration</span>
              </label>

              {form.eventEnabled && (
                <>
                  <div className="form-grid" style={{ marginTop: 8 }}>
                    <div>
                      <label className="field-label" htmlFor="c-event-type">Event type</label>
                      <select id="c-event-type" className="select" value={form.eventType} onChange={(e) => setField('eventType', e.target.value)}>
                        {EVENT_TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="c-event-date">Date &amp; time (SGT)</label>
                      <input id="c-event-date" type="datetime-local" className={inputClass('c-event-date')} value={form.eventDate} onChange={(e) => setField('eventDate', e.target.value)} aria-invalid={!!fieldErrors['c-event-date']} />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="c-event-location">Location</label>
                      <input id="c-event-location" className="input" value={form.eventLocation} onChange={(e) => setField('eventLocation', e.target.value)} placeholder="e.g. Our home" />
                    </div>
                  </div>
                  <label className="check-row" style={{ marginTop: 8 }}>
                    <input type="checkbox" checked={form.rsvpEnabled} onChange={(e) => setField('rsvpEnabled', e.target.checked)} />
                    <span>Collect RSVPs on the registry page</span>
                  </label>
                </>
              )}

              {form.mode === 'expecting' && (
                <>
                  <label className="check-row">
                    <input type="checkbox" checked={form.genderPredictionsEnabled}
                      onChange={(e) => setField('genderPredictionsEnabled', e.target.checked)} />
                    <span>Team Boy or Team Girl</span>
                  </label>
                  <label className="check-row">
                    <input type="checkbox" checked={form.birthdayPredictionsEnabled}
                      onChange={(e) => setField('birthdayPredictionsEnabled', e.target.checked)} />
                    <span>Guess the baby’s birthday</span>
                  </label>
                </>
              )}
            </section>

            <section className="create-section">
              <h2>3. Privacy &amp; access</h2>
              <label className="check-row">
                <input id="c-private" type="checkbox" checked={form.privateRegistry} onChange={(e) => setField('privateRegistry', e.target.checked)} />
                <span>Make this registry private</span>
              </label>
              <p className="field-hint">Private registries ask visitors for a password before they can view the page.</p>
              {form.privateRegistry && (
                <div className="form-grid" style={{ marginTop: 10 }}>
                  <div>
                    <label className="field-label" htmlFor="c-guest-pw">Guest password (required)</label>
                    <input id="c-guest-pw" type="password" className={inputClass('c-guest-pw')} value={form.accessPassword} onChange={(e) => setField('accessPassword', e.target.value)} placeholder="At least 4 characters" aria-invalid={!!fieldErrors['c-guest-pw']} />
                  </div>
                </div>
              )}
              <div className="form-grid" style={{ marginTop: 12 }}>
                <div>
                  <label className="field-label" htmlFor="c-admin-pw">Admin password (required)</label>
                  <input id="c-admin-pw" type="password" className={inputClass('c-admin-pw')} value={form.adminPassword} onChange={(e) => setField('adminPassword', e.target.value)} placeholder="At least 6 characters" aria-invalid={!!fieldErrors['c-admin-pw']} />
                </div>
                <div>
                  <label className="field-label" htmlFor="c-admin-pw2">Confirm admin password</label>
                  <input id="c-admin-pw2" type="password" className={inputClass('c-admin-pw2')} value={form.adminPasswordConfirm} onChange={(e) => setField('adminPasswordConfirm', e.target.value)} aria-invalid={!!fieldErrors['c-admin-pw2']} />
                </div>
              </div>
            </section>

            <section className="create-section">
              <h2>4. Registry</h2>
              <p className="section-sub" style={{ marginTop: -6 }}>Start with a ready-made registry or add your own items later in the admin.</p>
              <div className="radio-row">
                <button type="button" className={`radio-card ${form.template === 'suggested' ? 'active' : ''}`}
                  aria-pressed={form.template === 'suggested'} onClick={() => setField('template', 'suggested')}>
                  Suggested list
                </button>
                <button type="button" className={`radio-card ${form.template === 'later' ? 'active' : ''}`}
                  aria-pressed={form.template === 'later'} onClick={() => setField('template', 'later')}>
                  Add later
                </button>
              </div>
              {form.template === 'suggested' && suggestedLists.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <label className="field-label" htmlFor="c-suggested-list">Standard registry list</label>
                  <select id="c-suggested-list" className="select" value={form.suggestedListId || defaultListId}
                    onChange={(e) => setField('suggestedListId', e.target.value)}>
                    {suggestedLists.map((list) => (
                      <option key={list.id} value={list.id}>{list.label} ({list.count} items)</option>
                    ))}
                  </select>
                </div>
              )}
              <p className="field-hint">
                {form.template === 'suggested'
                  ? 'Starts with a standard list you can edit or remove.'
                  : 'Starts with just the Surprise Us card. Add items any time from the admin.'}
              </p>
            </section>

            <section className="create-section">
              <h2>5. Design</h2>
              <div className="design-fields">
                <div>
                  <span className="field-label">Colour theme</span>
                  <ThemePicker value={form.themeColor} onChange={(value) => setField('themeColor', value)} showSwatches={false} showHint={false} />
                </div>

                <div>
                  <label className="field-label">Photo backdrop (Optional)</label>
                  <BackdropPicker
                    id="c-backdrop"
                    value={form.wishBackdrop}
                    onChange={(value) => setField('wishBackdrop', value)}
                    onFile={uploadBackdrop}
                  />
                </div>
              </div>
            </section>

            <button type="submit" className="btn-primary create-submit" disabled={busy}>
              {busy ? 'Creating your registry…' : 'Create'}
            </button>
          </form>

          <aside className="preview-column">
            <div className="preview-title-row">
              <span>Live preview</span>
            </div>
            <RegistryPreview form={form} wishes={LIVE_WISHES} slug={previewSlug} />
            <p className="preview-hint">A sample of your registry page. Your guests will see your names, dates, wishes, guesses and baby registry.</p>
          </aside>
        </div>
      </main>

      <footer className="site-footer">
        <div className="wrap">
          <p>Cherish Wish. A registry made of wishes.</p>
          <p><a href="/developer" className="admin-link">Developer overview</a></p>
        </div>
      </footer>
    </div>
  );
}
