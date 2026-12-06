import { useState, useEffect, useCallback, useMemo } from 'react';
import { assetUrl, PUBLIC_SITE_URL, tenantAdminApi } from './api.js';
import { formatDate, formatSGD } from './lib/helpers.js';
import { DEFAULT_THEME_COLOR, applyThemeColor, clearThemeColor } from './lib/theme.js';
import ThemePicker from './components/ThemePicker.jsx';
import WishCard from './components/WishCard.jsx';
import RegistryPreview from './components/RegistryPreview.jsx';
import BackdropPicker from './components/BackdropPicker.jsx';
import { buildShareMessage } from './lib/share.js';
import { backdropForModeChange, defaultBackdropForMode } from './lib/backdrops.js';

const TABS = [
  { key: 'registry', label: 'Settings' },
  { key: 'items', label: 'Registry & Contributions' },
  { key: 'wishes', label: 'Wishes Collected' },
  { key: 'rsvps', label: 'RSVPs Collected' }
];

const EVENT_TYPE_OPTIONS = [
  { value: 'baby-shower', label: 'Baby Shower' },
  { value: 'first-month', label: 'Baby’s 1st Month' },
  { value: 'hundred-days', label: 'Baby 100 Days' },
  { value: 'other', label: 'Other Celebration' }
];

export default function AdminApp({ slug }) {
  const api = useMemo(() => tenantAdminApi(slug), [slug]);
  const [token, setTokenState] = useState(() => api.getToken());
  const [loginPw, setLoginPw] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginNotice, setLoginNotice] = useState('');
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('reset') || '');
  const [resetPw, setResetPw] = useState('');
  const [resetPw2, setResetPw2] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotError, setForgotError] = useState('');
  const initialTab = (() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    return TABS.some((t) => t.key === requested) ? requested : 'registry';
  })();
  const [tab, setTab] = useState(initialTab);
  const siteBase = PUBLIC_SITE_URL || window.location.origin;
  const [state, setState] = useState(null);
  const [shareDraft, setShareDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const rsvpsAvailable = !!(state?.config?.eventEnabled && state?.config?.rsvpEnabled);

  useEffect(() => {
    document.title = `Cherish Wish Admin · ${slug}`;
  }, [slug]);

  const adminThemeColor = state?.config?.themeColor || DEFAULT_THEME_COLOR;
  useEffect(() => {
    applyThemeColor(document.documentElement, adminThemeColor);
    return () => clearThemeColor(document.documentElement);
  }, [adminThemeColor]);

  const loadAll = useCallback(async () => {
    const [items, claims, config, wishes, rsvps] = await Promise.all([
      api.get('/items'),
      api.get('/claims'),
      api.get('/config'),
      api.get('/wishes'),
      api.get('/rsvps')
    ]);
    setState({
      items: items.items || [],
      claims: claims.claims || [],
      config,
      wishes: wishes.wishes || [],
      rsvps: rsvps.rsvps || [],
      rsvpSummary: rsvps.summary || { yes: 0, no: 0, pax: 0, total: 0 }
    });
  }, [api]);

  useEffect(() => {
    if (token) loadAll().catch((err) => {
      if (err.status === 401) {
        api.clearToken();
        setTokenState(null);
      }
      setLoginError(err.message);
    });
  }, [token, loadAll, api]);

  const login = async () => {
    setBusy(true);
    setLoginError('');
    try {
      const res = await api.login(loginPw);
      setTokenState(res.token);
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async (event) => {
    event.preventDefault();
    setResetError('');
    if (resetPw.length < 6) return setResetError('The new admin password must be at least 6 characters.');
    if (resetPw !== resetPw2) return setResetError('The passwords don’t match.');
    setResetBusy(true);
    try {
      await api.resetPassword(resetToken, resetPw);
      const url = new URL(window.location.href);
      url.searchParams.delete('reset');
      window.history.replaceState({}, '', url);
      setResetToken('');
      setResetPw('');
      setResetPw2('');
      setLoginNotice('Password updated. Sign in with your new password.');
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetBusy(false);
    }
  };

  const requestReset = async () => {
    setForgotError('');
    setForgotMsg('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      return setForgotError('Enter the admin email for this registry.');
    }
    setForgotBusy(true);
    try {
      await api.requestPasswordReset(forgotEmail.trim());
      setForgotMsg('If that email matches this registry, a reset link is on its way. Check your inbox.');
    } catch (err) {
      setForgotError(err.message);
    } finally {
      setForgotBusy(false);
    }
  };

  if (!token || !state) {
    if (resetToken) {
      return (
        <main className="admin-login-wrap">
          <form className="admin-login-card" onSubmit={submitReset}>
            <h1>Reset admin password</h1>
            <p>Choose a new password for <strong>{slug}</strong>.</p>
            {resetError && <div className="admin-error">{resetError}</div>}
            <input type="password" className="input" placeholder="New password (at least 6 characters)" value={resetPw}
              onChange={(e) => setResetPw(e.target.value)} autoFocus required />
            <input type="password" className="input" placeholder="Confirm new password" value={resetPw2}
              onChange={(e) => setResetPw2(e.target.value)} style={{ marginTop: 8 }} required />
            <button type="submit" className="btn-primary" style={{ marginTop: 14 }} disabled={resetBusy}>
              {resetBusy ? 'Saving…' : 'Set new password'}
            </button>
            <div className="admin-hint"><a href={`/r/${encodeURIComponent(slug)}/admin`}>Back to sign in</a></div>
          </form>
        </main>
      );
    }

    return (
      <main className="admin-login-wrap"><form className="admin-login-card" onSubmit={(e) => { e.preventDefault(); login(); }}>
          <h1>Cherish Wish Admin</h1>
          <p>Sign in to manage <strong>{slug}</strong>: wishes, registry, RSVPs and contributions.</p>
          {loginNotice && <p className="admin-success">{loginNotice}</p>}
          {token ? (
            <p className="admin-error">Your session expired. Please sign in again.</p>
          ) : null}
          <input type="password" className="input" placeholder="Registry admin password" value={loginPw}
            onChange={(e) => setLoginPw(e.target.value)} autoFocus required />
          {loginError && <div className="admin-error">{loginError}</div>}
          <button type="submit" className="btn-primary" style={{ marginTop: 14 }} disabled={busy}>{busy ? 'Checking…' : 'Sign In'}
          </button>
          <button type="button" className="admin-link-button" onClick={() => { setShowForgot((value) => !value); setForgotError(''); setForgotMsg(''); }}>
            Forgot admin password?
          </button>
          {showForgot && (
            <div className="admin-forgot-form">
              <p className="field-hint">We’ll email a reset link to the admin email saved in Settings.</p>
              <input type="email" className="input" placeholder="Admin email" value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)} required />
              <button type="button" className="btn-ghost" disabled={forgotBusy} onClick={requestReset}>
                {forgotBusy ? 'Sending…' : 'Email reset link'}
              </button>
              {forgotMsg && <p className="admin-success">{forgotMsg}</p>}
              {forgotError && <div className="admin-error">{forgotError}</div>}
            </div>
          )}
          <div className="admin-hint">Public page: <a href={`/r/${encodeURIComponent(slug)}`}>/r/{slug}</a>
          </div>
        </form>
      </main>
    );
  }

  return (
    <div className="admin-body"><header className="admin-bar"><span className="brand"><img className="brand-mark brand-mark-logo" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />Cherish Wish <span className="brand-suffix">Admin</span></span>
        <span className="admin-slug">/r/{slug}</span>
        <span className="header-spacer" /><a className="admin-top-link admin-top-link-primary" href={`${siteBase}/r/${encodeURIComponent(slug)}`}>Go to Registry</a>
      </header>

      <div className="wrap" style={{ paddingTop: 20 }}>
        <ShareBanner config={tab === 'registry' && shareDraft ? shareDraft : state.config} slug={slug} />
        <nav className="admin-tabs" role="tablist">
          {TABS.map((t) => {
            const disabled = t.key === 'rsvps' && !rsvpsAvailable;
            return (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
                disabled={disabled}
                className={`admin-tab ${tab === t.key ? 'active' : ''}`} onClick={() => !disabled && setTab(t.key)}>
                {t.label}
              </button>
            );
          })}
        </nav>

        <main style={{ paddingBottom: 40 }}>
          {tab === 'registry' && (
            <SettingsPanel config={state.config} wishes={state.wishes} refresh={loadAll} api={api} slug={slug}
              onDraftChange={setShareDraft} />
          )}
          {tab === 'wishes' && <WishesPanel config={state.config} wishes={state.wishes} refresh={loadAll} api={api} />}
          {tab === 'items' && (
            <ItemsPanel state={state} refresh={loadAll} api={api} />
          )}
          {tab === 'rsvps' && rsvpsAvailable && <EventPanel rsvps={state.rsvps} summary={state.rsvpSummary} refresh={loadAll} api={api} />}
        </main>
      </div>
    </div>
  );
}

/* ---------------- Settings ---------------- */

function settingsForm(config) {
  return {
    motherName: config.motherName || '',
    fatherName: config.fatherName || '',
    babyName: config.babyName || '',
    mode: config.mode || 'expecting',
    dueDate: toDateInput(config.dueDate),
    birthDate: toDateInput(config.birthDate),
    eventEnabled: !!config.eventEnabled,
    eventType: config.eventType || 'baby-shower',
    eventDate: toLocalInput(config.eventDate),
    eventLocation: config.eventLocation || '',
    rsvpEnabled: config.rsvpEnabled !== false,
    genderPredictionsEnabled: !!config.genderPredictionsEnabled,
    birthdayPredictionsEnabled: !!config.birthdayPredictionsEnabled,
    adminEmail: config.adminEmail || '',
    emailNotifications: !!config.emailNotifications,
    themeColor: config.themeColor || DEFAULT_THEME_COLOR,
    wishBackdrop: config.wishBackdrop || defaultBackdropForMode(config.mode || 'expecting')
  };
}

function SettingsPanel({ config, wishes, refresh, api, slug, onDraftChange }) {
  const siteBase = PUBLIC_SITE_URL || window.location.origin;
  const [form, setForm] = useState(() => settingsForm(config));
  const [privateRegistry, setPrivateRegistry] = useState(!!config.accessPasswordSet);
  const [guestPw, setGuestPw] = useState('');
  const [adminPw, setAdminPw] = useState('');
  const [adminPw2, setAdminPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setForm(settingsForm(config));
    setPrivateRegistry(!!config.accessPasswordSet);
  }, [config]);

  useEffect(() => {
    if (!onDraftChange) return;
    onDraftChange({
      ...config,
      motherName: form.motherName,
      fatherName: form.fatherName,
      babyName: form.babyName,
      mode: form.mode,
      dueDate: form.mode === 'expecting' ? form.dueDate : '',
      birthDate: form.mode === 'born' ? form.birthDate : '',
      eventEnabled: !!form.eventEnabled,
      eventType: form.eventType,
      eventDate: form.eventEnabled ? fromLocalInput(form.eventDate) : '',
      eventLocation: form.eventLocation.trim()
    });
  }, [form, config, onDraftChange]);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const setMode = (mode) => setForm((current) => ({
    ...current,
    mode,
    wishBackdrop: backdropForModeChange(current.wishBackdrop, current.mode, mode),
    ...(mode === 'born' ? { genderPredictionsEnabled: false, birthdayPredictionsEnabled: false } : {})
  }));

  const save = async () => {
    setErr('');
    setMsg('');
    if (!form.motherName.trim() && !form.fatherName.trim()) {
      return setErr('Add at least one parent name.');
    }
    if (form.mode === 'expecting' && !form.dueDate) {
      return setErr('Add an estimated due date.');
    }
    if (form.mode === 'born' && !form.birthDate) {
      return setErr('Add the baby’s birthday.');
    }
    if (form.eventEnabled && !form.eventDate) {
      return setErr('Add a date for the celebration, or turn the event off.');
    }
    if (privateRegistry) {
      if (!config.accessPasswordSet && guestPw.length < 4) {
        return setErr('Add a guest password of at least 4 characters.');
      }
      if (config.accessPasswordSet && guestPw && guestPw.length < 4) {
        return setErr('The new guest password must be at least 4 characters.');
      }
    }
    if (form.adminEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail.trim())) {
      return setErr('Add a valid admin email address.');
    }

    setBusy(true);
    try {
      const payload = {
        motherName: form.motherName.trim(),
        fatherName: form.fatherName.trim(),
        babyName: form.babyName.trim(),
        mode: form.mode,
        dueDate: form.mode === 'expecting' ? form.dueDate : '',
        birthDate: form.mode === 'born' ? form.birthDate : '',
        eventEnabled: !!form.eventEnabled,
        eventType: form.eventType,
        eventDate: form.eventEnabled ? fromLocalInput(form.eventDate) : '',
        eventLocation: form.eventLocation.trim(),
        rsvpEnabled: !!form.rsvpEnabled,
        genderPredictionsEnabled: form.mode === 'expecting' && !!form.genderPredictionsEnabled,
        birthdayPredictionsEnabled: form.mode === 'expecting' && !!form.birthdayPredictionsEnabled,
        adminEmail: form.adminEmail.trim(),
        emailNotifications: !!form.emailNotifications,
        themeColor: form.themeColor,
        wishBackdrop: form.wishBackdrop.trim()
      };
      if (privateRegistry && guestPw) payload.accessPassword = guestPw;
      if (!privateRegistry && config.accessPasswordSet) payload.accessPassword = '';

      await api.put('/config', payload);
      await refresh();
      setGuestPw('');
      setMsg('Settings saved.');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const changeAdminPassword = async () => {
    setErr('');
    setMsg('');
    if (adminPw.length < 6) return setErr('The new admin password must be at least 6 characters.');
    if (adminPw !== adminPw2) return setErr('The admin passwords don’t match.');
    try {
      await api.put('/config', { adminPassword: adminPw });
      api.clearToken();
      window.location.reload();
    } catch (e) {
      setErr(e.message);
    }
  };

  const uploadBackdrop = async (file) => {
    if (!file) return;
    setErr('');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api.post('/upload', { name: file.name, data: dataUrl });
      set('wishBackdrop', res.url);
    } catch (e) {
      setErr(e.message);
    }
  };

  const copyUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard unavailable */ }
  };

  const exportCsv = async () => {
    setErr('');
    setMsg('');
    try {
      const blob = await api.downloadExport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-export.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg('Export downloaded.');
    } catch (e) {
      setErr(e.message);
    }
  };

  const previewForm = {
    ...form,
    privateRegistry
  };

  return (
    <section className="admin-settings-shell">
      <div className="admin-url-stack">
        <div className="public-url-row">
          <span>Public URL</span>
          <code>{siteBase}/r/{slug}</code>
          <a href={`${siteBase}/r/${encodeURIComponent(slug)}`}>Open</a>
          <button type="button" className="btn-mini" onClick={() => copyUrl(`${siteBase}/r/${slug}`)}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div className="public-url-row">
          <span>Admin URL</span>
          <code>{siteBase}/r/{slug}/admin</code>
          <a href={`${siteBase}/r/${encodeURIComponent(slug)}/admin`}>Open</a>
        </div>
      </div>

      {err && <div className="admin-error">{err}</div>}
      {msg && <p className="admin-success" style={{ margin: '0 0 14px' }}>{msg}</p>}

      <div className="create-layout admin-settings-layout">
        <form className="create-card admin-settings-card" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <section className="create-section">
            <h2>1. The family</h2>
            <div className="form-grid">
              <div><label className="field-label" htmlFor="s-mother">Your name</label><input id="s-mother" className="input" value={form.motherName} onChange={(e) => set('motherName', e.target.value)} placeholder="e.g. Aurora" /></div>
              <div><label className="field-label" htmlFor="s-father">Partner’s name (optional)</label><input id="s-father" className="input" value={form.fatherName} onChange={(e) => set('fatherName', e.target.value)} placeholder="e.g. Elias" /></div>
              <div><label className="field-label" htmlFor="s-baby">Baby’s name (optional)</label><input id="s-baby" className="input" value={form.babyName} onChange={(e) => set('babyName', e.target.value)} placeholder="Used in the baby registry heading" /></div>
            </div>
          </section>

          <section className="create-section">
            <h2>2. Where are you in the story?</h2>
            <div className="radio-row">
              <button type="button" className={`radio-card ${form.mode === 'expecting' ? 'active' : ''}`}
                aria-pressed={form.mode === 'expecting'} onClick={() => setMode('expecting')}>
                Baby shower · expecting
              </button>
              <button type="button" className={`radio-card ${form.mode === 'born' ? 'active' : ''}`}
                aria-pressed={form.mode === 'born'} onClick={() => setMode('born')}>
                Baby just born
              </button>
            </div>

            {form.mode === 'expecting' ? (
              <div className="form-grid" style={{ marginTop: 12 }}>
                <div>
                  <label className="field-label" htmlFor="s-due">Estimated due date</label>
                  <input id="s-due" type="date" className="input" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="form-grid" style={{ marginTop: 12 }}>
                <div>
                  <label className="field-label" htmlFor="s-birth">Baby’s birthday</label>
                  <input id="s-birth" type="date" className="input" value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
                </div>
              </div>
            )}

            <label className="check-row" style={{ marginTop: 14 }}>
              <input type="checkbox" checked={form.eventEnabled} onChange={(e) => set('eventEnabled', e.target.checked)} />
              <span>We’re having a celebration</span>
            </label>
            {form.eventEnabled && (
              <>
                <div className="form-grid" style={{ marginTop: 8 }}>
                  <div>
                    <label className="field-label" htmlFor="s-event-type">Event type</label>
                    <select id="s-event-type" className="select" value={form.eventType} onChange={(e) => set('eventType', e.target.value)}>
                      {EVENT_TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="s-event-date">Date &amp; time (SGT)</label>
                    <input id="s-event-date" type="datetime-local" className="input" value={form.eventDate} onChange={(e) => set('eventDate', e.target.value)} />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="s-event-location">Location</label>
                    <input id="s-event-location" className="input" value={form.eventLocation} onChange={(e) => set('eventLocation', e.target.value)} placeholder="e.g. Our home" />
                  </div>
                </div>
                <label className="check-row" style={{ marginTop: 8 }}>
                  <input type="checkbox" checked={form.rsvpEnabled} onChange={(e) => set('rsvpEnabled', e.target.checked)} />
                  <span>Collect RSVPs on the registry page</span>
                </label>
              </>
            )}

            {form.mode === 'expecting' && (
              <>
                <label className="check-row">
                  <input type="checkbox" checked={form.genderPredictionsEnabled} onChange={(e) => set('genderPredictionsEnabled', e.target.checked)} />
                  <span>Team Boy or Team Girl</span>
                </label>
                <label className="check-row">
                  <input type="checkbox" checked={form.birthdayPredictionsEnabled} onChange={(e) => set('birthdayPredictionsEnabled', e.target.checked)} />
                  <span>Guess the baby’s birthday</span>
                </label>
              </>
            )}
          </section>

          <section className="create-section">
            <h2>3. Privacy &amp; access</h2>
            <label className="check-row">
              <input type="checkbox" checked={privateRegistry} onChange={(e) => setPrivateRegistry(e.target.checked)} />
              <span>Make this registry private</span>
            </label>
            {privateRegistry && (
              <div className="form-grid" style={{ marginTop: 10 }}>
                <div>
                  <label className="field-label" htmlFor="s-guest-pw">Guest password</label>
                  <input id="s-guest-pw" type="password" className="input" value={guestPw} onChange={(e) => setGuestPw(e.target.value)}
                    placeholder={config.accessPasswordSet ? 'Leave blank to keep the current password' : 'At least 4 characters'} />
                  {config.accessPasswordSet && (
                    <p className="field-hint">
                      {config.guestPassword
                        ? <>Current guest password: <strong>{config.guestPassword}</strong></>
                        : 'A guest password is already set. Enter it again if you want it included in share messages.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="form-grid" style={{ marginTop: 12 }}>
              <div>
                <label className="field-label" htmlFor="s-admin-pw">New admin password (optional)</label>
                <input id="s-admin-pw" type="password" className="input" value={adminPw} onChange={(e) => setAdminPw(e.target.value)} placeholder="At least 6 characters" />
              </div>
              <div>
                <label className="field-label" htmlFor="s-admin-pw2">Confirm new admin password</label>
                <input id="s-admin-pw2" type="password" className="input" value={adminPw2} onChange={(e) => setAdminPw2(e.target.value)} />
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem' }} onClick={changeAdminPassword}>Change admin password</button>
            </div>
          </section>

          <section className="create-section">
            <h2>4. Notifications</h2>
            <div className="form-grid">
              <div>
                <label className="field-label" htmlFor="s-admin-email">Admin email</label>
                <input id="s-admin-email" type="email" className="input" value={form.adminEmail}
                  onChange={(e) => set('adminEmail', e.target.value)} placeholder="you@example.com" />
              </div>
            </div>
            <label className="check-row">
              <input type="checkbox" checked={form.emailNotifications}
                onChange={(e) => set('emailNotifications', e.target.checked)} />
              <span>Email me when someone sends a wish, RSVP or gift</span>
            </label>
            <p className="field-hint">Used for registry notifications and admin password recovery. Notifications require email delivery on the server.</p>
          </section>

          <section className="create-section">
            <h2>5. Design</h2>
            <div className="design-fields">
              <div>
                <span className="field-label">Colour theme</span>
                <ThemePicker value={form.themeColor} onChange={(value) => set('themeColor', value)} showSwatches={false} showHint={false} />
              </div>
              <div>
                <label className="field-label">Photo backdrop (Optional)</label>
                <BackdropPicker
                  id="s-backdrop"
                  value={form.wishBackdrop}
                  onChange={(value) => set('wishBackdrop', value)}
                  onFile={uploadBackdrop}
                />
              </div>
            </div>
          </section>

          <div className="admin-settings-actions">
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
            <button type="button" className="btn-mini" style={{ background: 'var(--gold-deep)' }} onClick={exportCsv}>Export CSV</button>
          </div>
        </form>

        <aside className="preview-column">
          <div className="preview-title-row">
            <span>Live preview</span>
          </div>
          <RegistryPreview
            form={previewForm}
            wishes={wishes.length ? wishes : undefined}
            slug={slug}
          />
        </aside>
      </div>
    </section>
  );
}


/* ---------------- Registry & payment ---------------- */

function ItemsPanel({ state, refresh, api }) {
  const { items, config } = state;
  const surpriseItem = items.find((item) => item.wildcard);
  const giftItems = items.filter((i) => !i.wildcard);
  const tracked = giftItems.map((item) => {
    let claimed = 0;
    let funded = 0;
    let pending = 0;
    for (const claim of state.claims) {
      if (claim.itemId !== item.id || claim.status === 'released') continue;
      if (claim.path === 'A') claimed += Number(claim.qty) || 0;
      if (claim.path === 'B') {
        if (claim.status === 'pending') pending += Number(claim.cashAmount) || 0;
        else funded += Number(claim.cashAmount) || 0;
      }
    }
    const unitPrice = Number(item.priceSGD) || 0;
    const needed = Number(item.needed) || 1;
    const total = unitPrice * needed;
    const covered = unitPrice * claimed + funded;
    return {
      ...item,
      claimed,
      funded,
      pending,
      total,
      remaining: Math.max(0, total - covered),
      full: claimed >= needed || covered >= total
    };
  });
  const trackedSorted = [...tracked].sort((a, b) => {
    if (a.full !== b.full) return a.full ? 1 : -1;
    return (Number(a.priceSGD) || 0) - (Number(b.priceSGD) || 0);
  });
  const claimedUnits = tracked.reduce((sum, item) => sum + item.claimed, 0);
  const allCashClaims = state.claims.filter((claim) => claim.status !== 'released' && claim.path === 'B');
  const totalFunded = allCashClaims
    .filter((claim) => claim.status !== 'pending')
    .reduce((sum, claim) => sum + (Number(claim.cashAmount) || 0), 0);
  const itemTitleById = Object.fromEntries(items.map((item) => [item.id, item.title]));
  const existingKeys = new Set(giftItems.flatMap((item) => [
    item.title?.toLowerCase(),
    item.link
  ]).filter(Boolean));
  const contributions = state.claims
    .filter((claim) => claim.status !== 'released')
    .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));

  const [editing, setEditing] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractMsg, setExtractMsg] = useState('');
  const [extractError, setExtractError] = useState('');
  const [surprise, setSurprise] = useState({
    title: config.surpriseTitle || '',
    note: config.surpriseNote || '',
    image: surpriseItem?.image || ''
  });
  const [surpriseMsg, setSurpriseMsg] = useState('');
  const [payment, setPayment] = useState({
    paynowQR: config.paynowQR || '',
    paynowPhone: config.paynowPhone || '',
    paynowDefaultAmount: config.paynowDefaultAmount || 10
  });
  const [paymentMsg, setPaymentMsg] = useState('');
  const [qrBusy, setQrBusy] = useState(false);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationLabel, setRecommendationLabel] = useState('');
  const [recommendationBusy, setRecommendationBusy] = useState('');
  const recommendedItems = recommendations.filter((item) => (
    !existingKeys.has(item.title?.toLowerCase())
    && (!item.link || !existingKeys.has(item.link))
  ));

  useEffect(() => {
    let cancelled = false;
    api.get('/suggested-items')
      .then((res) => {
        if (cancelled) return;
        setRecommendations(res.items || []);
        setRecommendationLabel(res.list?.label || '');
      })
      .catch(() => { /* recommendations are optional */ });
    return () => { cancelled = true; };
  }, [api]);

  useEffect(() => {
    setSurprise({
      title: config.surpriseTitle || '',
      note: config.surpriseNote || '',
      image: surpriseItem?.image || ''
    });
  }, [config.surpriseTitle, config.surpriseNote, surpriseItem?.image]);

  useEffect(() => {
    setPayment({
      paynowQR: config.paynowQR || '',
      paynowPhone: config.paynowPhone || '',
      paynowDefaultAmount: config.paynowDefaultAmount || 10
    });
  }, [config.paynowQR, config.paynowPhone, config.paynowDefaultAmount]);

  const form = editing || {};
  const setField = (key, value) => setEditing((current) => ({ ...current, [key]: value }));

  const saveSurprise = async () => {
    setErr('');
    setSurpriseMsg('');
    try {
      await api.put('/config', {
        surpriseTitle: surprise.title.trim(),
        surpriseNote: surprise.note.trim()
      });
      if (surpriseItem) {
        await api.put(`/items/${surpriseItem.id}`, { image: surprise.image || null });
      }
      await refresh();
      setSurpriseMsg('Surprise card updated.');
    } catch (e) {
      setErr(e.message);
    }
  };

  const savePayment = async () => {
    setErr('');
    setPaymentMsg('');
    try {
      await api.put('/config', {
        paynowQR: payment.paynowQR.trim(),
        paynowPhone: payment.paynowPhone.trim(),
        paynowDefaultAmount: Number(payment.paynowDefaultAmount) || 10
      });
      await refresh();
      setPaymentMsg('PayNow settings saved.');
    } catch (e) {
      setErr(e.message);
    }
  };

  const uploadQr = async (file) => {
    setErr('');
    setQrBusy(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api.post('/upload', { name: file.name, data: dataUrl });
      setPayment((current) => ({ ...current, paynowQR: res.url }));
    } catch (e) {
      setErr(e.message);
    } finally {
      setQrBusy(false);
    }
  };

  const uploadSurpriseImage = async (file) => {
    if (!file) return;
    setErr('');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api.post('/upload', { name: file.name, data: dataUrl });
      setSurprise((current) => ({ ...current, image: res.url }));
    } catch (e) {
      setErr(e.message);
    }
  };

  const saveItem = async () => {
    if (!form.title?.trim()) return setErr('Item name is required.');
    setErr('');
    setBusy(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category || 'stocking-stuffers',
        image: form.image || null,
        priceSGD: Number(form.priceSGD) || 0,
        needed: form.id ? Math.max(1, Number(form.needed) || 1) : 1,
        note: (form.note || '').trim(),
        link: (form.link || '').trim() || null
      };
      if (editing?.id) await api.put(`/items/${editing.id}`, payload);
      else await api.post('/items', payload);
      setEditing(null);
      setExtractMsg('');
      refresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const extractProduct = async () => {
    const url = (form.link || '').trim();
    if (!url) {
      return setExtractError('Paste a product URL first, or fill in the item details manually below.');
    }
    setErr('');
    setExtractMsg('');
    setExtractError('');
    setExtracting(true);
    try {
      const res = await api.post('/extract-product', { url });
      setEditing((current) => ({
        ...current,
        title: res.title || '',
        image: res.image || '',
        priceSGD: res.priceSGD ?? '',
        link: res.url || url
      }));
      setExtractMsg('Product details refreshed. Check them before saving.');
    } catch (e) {
      const message = e.message || 'Could not auto-fill this product.';
      setExtractError(message.includes('manual')
        ? message
        : `${message} Fill in the item name, price and image manually below.`);
    } finally {
      setExtracting(false);
    }
  };

  const uploadImage = async (file) => {
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
    const res = await api.post('/upload', { name: file.name, data: dataUrl });
    setField('image', res.url);
  };

  const addRecommendation = async (item) => {
    setErr('');
    setRecommendationBusy(item.id);
    try {
      await api.post('/items', {
        title: item.title,
        category: item.category || 'stocking-stuffers',
        image: item.image || null,
        priceSGD: Number(item.priceSGD) || 0,
        needed: Number(item.needed) || 1,
        note: item.note || '',
        link: item.link || null
      });
      await refresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setRecommendationBusy('');
    }
  };

  const deleteAllItems = async () => {
    if (!giftItems.length) return;
    if (!window.confirm('Delete every registry item and its contributions? The Surprise Us card will stay.')) return;
    setErr('');
    setBusy(true);
    try {
      await api.del('/items');
      await refresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadItemsCsv = () => {
    const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['#', 'Item', 'Unit value SGD', 'Quantity', 'Claimed', 'Funded SGD', 'Remaining SGD', 'Product URL', 'Note'],
      ...trackedSorted.map((item, index) => [
        index + 1,
        item.title,
        item.priceSGD,
        item.needed,
        item.claimed,
        item.funded,
        item.remaining,
        item.link || '',
        item.note || ''
      ])
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'registry-items.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const previewItem = editing
    ? {
        ...editing,
        id: editing.id || 'preview',
        priceSGD: Number(editing.priceSGD) || 0,
        needed: Number(editing.needed) || 1,
        claimedUnits: 0,
        funded: 0,
        wildcard: false
      }
    : null;

  return (
    <section className="admin-panel"><h2>Registry &amp; contributions</h2>
      <p className="admin-intro">Add a product link and auto-fill the card, then track claims and PayNow contributions below. Cards are ordered by price, with fully gifted items at the bottom.</p>

      <div className="stat-row" style={{ marginTop: 16 }}>
        <StatCard num={tracked.length} label="Registry Items" />
        <StatCard num={claimedUnits} label="Gifted" />
        <StatCard num={formatSGD(totalFunded)} label="Funded" />
      </div>

      {err && <div className="admin-error">{err}</div>}

      <div className="admin-duo">
        <div className="payment-settings">
        <h3 className="admin-subhead">PayNow (optional)</h3>
        <p className="field-hint" style={{ margin: '-4px 0 10px' }}>
          Leave these blank if guests already know your PayNow details. They can still chip in and record the contribution.
        </p>
        <div className="form-grid">
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="field-label">QR code</label>
            <div className="upload-row">
              <input className="input" style={{ flex: 1 }} placeholder="/uploads/… or https://…" value={payment.paynowQR} onChange={(e) => setPayment({ ...payment, paynowQR: e.target.value })} />
              <input type="file" accept="image/*" style={{ display: 'none' }} id="paynow-qr-file"
                onChange={(e) => e.target.files?.[0] && uploadQr(e.target.files[0])} />
              <label htmlFor="paynow-qr-file" className="btn-mini" style={{ cursor: 'pointer', display: 'inline-block' }}>{qrBusy ? 'Uploading…' : 'Upload QR'}</label>
            </div>
            {payment.paynowQR && <img className="paynow-qr-preview" src={assetUrl(payment.paynowQR)} alt="PayNow QR preview" />}
          </div>
          <div>
            <label className="field-label" htmlFor="paynow-phone">Or PayNow phone number</label>
            <input id="paynow-phone" className="input" value={payment.paynowPhone} onChange={(e) => setPayment({ ...payment, paynowPhone: e.target.value })} placeholder="e.g. 9123 4567" />
          </div>
          <div>
            <label className="field-label" htmlFor="paynow-default">Default contribution (SGD)</label>
            <input id="paynow-default" type="number" min="1" step="1" className="input" value={payment.paynowDefaultAmount} onChange={(e) => setPayment({ ...payment, paynowDefaultAmount: e.target.value })} />
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn-mini" onClick={savePayment}>Save PayNow</button>
          {paymentMsg && <span className="admin-success">{paymentMsg}</span>}
        </div>
      </div>

      <div className="surprise-editor"><span className="status-eyebrow">Permanent card</span>
        <div className="form-grid" style={{ marginTop: 8 }}>
          <div><label className="field-label" htmlFor="s-title">Card title</label><input id="s-title" className="input" value={surprise.title} onChange={(e) => setSurprise({ ...surprise, title: e.target.value })} placeholder="Surprise Us" /></div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="field-label" htmlFor="s-note">Preferred items / note shown to guests</label>
            <textarea id="s-note" className="textarea" value={surprise.note} onChange={(e) => setSurprise({ ...surprise, note: e.target.value })} placeholder="e.g. We’d love books, bath essentials or anything soft. Or chip in via PayNow and we’ll pick something lovely." />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="field-label">Card photo</label>
            <div className="upload-row">
              <input className="input" style={{ flex: 1 }} placeholder="/uploads/… or https://…" value={surprise.image || ''} onChange={(e) => setSurprise({ ...surprise, image: e.target.value })} />
              <input type="file" accept="image/*" style={{ display: 'none' }} id="surprise-photo"
                onChange={(e) => e.target.files?.[0] && uploadSurpriseImage(e.target.files[0])} />
              <label htmlFor="surprise-photo" className="btn-mini" style={{ cursor: 'pointer', display: 'inline-block' }}>Upload photo</label>
            </div>
            {surprise.image && <img className="surprise-card-photo-preview" src={assetUrl(surprise.image)} alt="Surprise card preview" />}
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn-mini" onClick={saveSurprise}>Save Surprise card</button>
          {surpriseMsg && <span className="admin-success">{surpriseMsg}</span>}
        </div>
      </div>
      </div>

      <div className="panel-heading-row" style={{ marginTop: 18 }}>
        <h3 className="admin-subhead">Registry items</h3>
        <div className="dev-actions">
          <button type="button" className="btn-mini" onClick={downloadItemsCsv} disabled={!trackedSorted.length}>Download CSV</button>
          <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem', color: 'var(--berry)' }}
            onClick={deleteAllItems} disabled={!giftItems.length || busy}>Delete all</button>
          <button type="button" className="btn-mini" onClick={() => { setEditing({ title: '', priceSGD: 10, needed: 1, image: '', note: '', link: '' }); setExtractMsg(''); setExtractError(''); setErr(''); }}>
            + Add item
          </button>
        </div>
      </div>

      {editing && (
        <form className="item-editor" onSubmit={(e) => { e.preventDefault(); saveItem(); }}>
          <h3 className="admin-subhead">{editing.id ? `Editing: ${editing.title}` : 'New registry item'}</h3>
          <div className="item-editor-layout">
            <div>
              <label className="field-label" htmlFor="i-link">Product URL</label>
              <div className="upload-row">
                <input id="i-link" className="input" style={{ flex: 1 }} placeholder="Paste a Shopee, store or product link" value={form.link || ''} onChange={(e) => { setField('link', e.target.value); setExtractMsg(''); setExtractError(''); }} />
                <button type="button" className="btn-mini" onClick={extractProduct} disabled={extracting}>
                  {extracting ? 'Extracting…' : 'Auto-fill with AI'}
                </button>
              </div>
              {extractMsg && <p className="field-hint" style={{ color: 'var(--forest)' }}>{extractMsg}</p>}
              {extractError && <p className="field-hint field-hint-error">{extractError}</p>}

              <div className="form-grid" style={{ marginTop: 12 }}>
                <div><label className="field-label" htmlFor="i-title">Item name *</label><input id="i-title" className="input" value={form.title || ''} onChange={(e) => setField('title', e.target.value)} required /></div>
                <div>
                  <label className="field-label" htmlFor="i-price">Lowest unit price (SGD)</label>
                  <input id="i-price" type="number" step="0.01" min="0" className="input" value={form.priceSGD ?? ''} onChange={(e) => setField('priceSGD', e.target.value)} />
                  <div className="quick-cash-row" style={{ marginTop: 6 }}>
                    {[1, 5, 10, 20, 50].map((amount) => (
                      <button key={amount} type="button" className={`chip ${Number(form.priceSGD) === amount ? 'active' : ''}`} onClick={() => setField('priceSGD', amount)}>${amount}</button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <label className="field-label" htmlFor="i-note">Parent note (shown on card)</label>
                <textarea id="i-note" className="textarea" value={form.note || ''} onChange={(e) => setField('note', e.target.value)} />
              </div>

              <div style={{ marginTop: 12 }}>
                <label className="field-label">Image — auto-filled, paste a URL or upload</label>
                <div className="upload-row"><input className="input" style={{ flex: 1 }} placeholder="/uploads/… or https://…" value={form.image || ''} onChange={(e) => setField('image', e.target.value)} />
                  <input type="file" accept="image/*" style={{ display: 'none' }} id="i-file"
                    onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0])} />
                  <label htmlFor="i-file" className="btn-mini" style={{ cursor: 'pointer', display: 'inline-block' }}>Upload file</label>
                </div>
              </div>

              <p className="field-hint">Each new card starts as one item. The public registry sorts by lowest unit price.</p>
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="btn-mini" disabled={busy}>{busy ? 'Saving…' : 'Save item'}</button>{' '}
                <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem' }} onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div>

            <aside className="item-preview">
              <span className="status-eyebrow">Guest card preview</span>
              {previewItem ? (
                <div className="item-preview-card">
                  <WishCard item={previewItem} claimed={false} onGift={() => {}} />
                </div>
              ) : null}
            </aside>
          </div>
        </form>
      )}

      <div className="table-scroll" style={{ marginTop: 14 }}><table className="admin-table"><thead><tr><th>#</th><th>Item</th><th>Unit value</th><th>Quantity</th><th>Claimed</th><th>Funded</th><th></th></tr></thead>
          <tbody>
            {trackedSorted.map((item, index) => (
              <tr key={item.id} className={item.full ? 'fully-gifted' : ''}>
                <td>{index + 1}</td>
                <td><strong>{item.title}</strong>
                  {item.image && <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>image set</div>}
                  {item.link && <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>product link</div>}
                </td>
                <td>{formatSGD(item.priceSGD)}</td>
                <td>×{item.needed}</td>
                <td>{item.claimed} of {item.needed}</td>
                <td>
                  {formatSGD(item.funded)}
                  {item.pending > 0 && <div className="dev-sub">+{formatSGD(item.pending)} pending</div>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" onClick={() => { setEditing({ ...item }); setExtractMsg(''); setExtractError(''); }}>Edit</button>
                  <button type="button" className="danger" style={{ marginLeft: 4 }}
                    onClick={() => { if (window.confirm(`Delete "${item.title}"?`)) api.del(`/items/${item.id}`).then(refresh); }}>Delete</button>
                </td>
              </tr>
            ))}
            {!tracked.length && (
              <tr><td colSpan={7}><p className="empty-note">No registry items yet — the Surprise card is still open for contributions.</p></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="panel-heading-row" style={{ marginTop: 22 }}>
        <h3 className="admin-subhead">Recommended for this registry</h3>
        {recommendationLabel && <span className="tag gold">{recommendationLabel}</span>}
      </div>
      <p className="admin-intro">
        {giftItems.length
          ? 'A few ideas from your standard registry list. Add anything that is missing.'
          : 'Your registry is empty. Add a few recommendations to get started.'}
      </p>
      {recommendedItems.length ? (
        <div className="recommendation-grid">
          {recommendedItems.map((item) => (
            <div className="recommendation-card" key={item.id}>
              <strong>{item.title}</strong>
              <span>{formatSGD(item.priceSGD)} · ×{item.needed || 1}</span>
              {item.note && <p>{item.note}</p>}
              <button type="button" className="btn-mini" onClick={() => addRecommendation(item)} disabled={recommendationBusy === item.id}>
                {recommendationBusy === item.id ? 'Adding…' : '+ Add'}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty-note">Nothing left to recommend from this standard list.</p>
      )}

      <div className="panel-heading-row" style={{ marginTop: 22 }}>
        <h3 className="admin-subhead">Who contributed what</h3>
      </div>
      <p className="admin-intro">Every gift and PayNow contribution, with the guest name and time it was submitted.</p>
      <div className="table-scroll">
        <table className="admin-table">
          <thead>
            <tr><th>When</th><th>Who</th><th>Contact</th><th>Item</th><th>Contribution</th><th>Note</th><th>Status</th></tr>
          </thead>
          <tbody>
            {contributions.map((claim) => (
              <tr key={claim.id}>
                <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--muted)' }}>
                  {new Date(claim.createdAt).toLocaleString('en-GB')}
                </td>
                <td><strong>{claim.guestName || 'Anonymous'}</strong></td>
                <td style={{ fontSize: '0.78rem' }}>{claim.guestEmail || claim.email || '—'}</td>
                <td>{itemTitleById[claim.itemId] || 'Surprise gift'}</td>
                <td>
                  {claim.path === 'A'
                    ? `Brought ×${Number(claim.qty) || 1}`
                    : `PayNow ${formatSGD(claim.cashAmount)}`}
                  {claim.buyElsewhere && <div className="dev-sub">buying elsewhere</div>}
                </td>
                <td style={{ maxWidth: 260, fontSize: '0.8rem' }}>
                  {claim.giftNote || claim.wish || '—'}
                </td>
                <td>
                  {claim.status === 'pending'
                    ? <span className="tag pending">Pending</span>
                    : <span className="tag green">Recorded</span>}
                </td>
              </tr>
            ))}
            {!contributions.length && (
              <tr><td colSpan={7}><p className="empty-note">No contributions yet.</p></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}


/* ---------------- Wishes ---------------- */

function WishesPanel({ wishes, refresh, api }) {
  const boy = wishes.filter((w) => w.vote === 'boy').length;
  const girl = wishes.filter((w) => w.vote === 'girl').length;
  const birthdays = wishes.filter((w) => w.predictedBirthday).length;

  const remove = async (wish) => {
    if (!window.confirm('Delete this wish? This can’t be undone.')) return;
    await api.del(`/wishes/${wish.id}`);
    refresh();
  };

  return (
    <section className="admin-panel"><h2>Wishes collected</h2>
      <p className="admin-intro">A read-only view of every wish sent to the registry. Wish form wording and guess options live in Settings.</p>

      <div className="stat-row">
        <StatCard num={wishes.length} label="Wishes sent" />
        <StatCard num={boy} label="Team Boy" tone="boy" />
        <StatCard num={girl} label="Team Girl" tone="girl" />
        <StatCard num={birthdays} label="Birthday guesses" />
      </div>

      {wishes.length ? (
        <div className="table-scroll"><table className="admin-table"><thead><tr><th>From</th><th>Wish</th><th>Guess</th><th>Date</th><th></th></tr></thead>
            <tbody>
              {wishes.map((wish) => (
                <tr key={wish.id}>
                  <td><strong>{wish.name || 'A little secret'}</strong>
                    {wish.email && <div className="dev-sub">{wish.email}</div>}
                  </td>
                  <td style={{ maxWidth: 340, fontSize: '0.84rem' }}>{wish.message}</td>
                  <td>
                    {wish.vote && <span className={`tag ${wish.vote}`}>{wish.vote === 'boy' ? 'Team Boy' : 'Team Girl'}</span>}
                    {wish.predictedBirthday && <div style={{ marginTop: 4 }}><span className="tag date">Predict Birthday: {formatDate(wish.predictedBirthday)}</span></div>}
                  </td>
                  <td style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{new Date(wish.createdAt).toLocaleString('en-GB')}</td>
                  <td><button type="button" className="danger" onClick={() => remove(wish)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty-note">No wishes yet — share the link and watch the collection grow.</p>
      )}
    </section>
  );
}

/* ---------------- Event & RSVPs ---------------- */

function EventPanel({ rsvps, summary, refresh, api }) {
  const remove = async (rsvp) => {
    if (!window.confirm(`Remove the RSVP from ${rsvp.name}?`)) return;
    await api.del(`/rsvps/${rsvp.id}`);
    refresh();
  };

  return (
    <section className="admin-panel"><h2>Event &amp; RSVPs collected</h2>
      <p className="admin-intro">A read-only view of your celebration replies. Event details and RSVP settings live in Settings.</p>

      <div className="stat-row">
        <StatCard num={summary.yes} label="Attending" />
        <StatCard num={summary.no} label="Not attending" />
      </div>

      {rsvps.length ? (
        <div className="table-scroll"><table className="admin-table"><thead><tr><th>Name</th><th>Response</th><th>Pax</th><th>Note</th><th>Date</th><th></th></tr></thead>
            <tbody>
              {rsvps.map((rsvp) => (
                <tr key={rsvp.id}>
                  <td><strong>{rsvp.name}</strong>
                    {rsvp.email && <div className="dev-sub">{rsvp.email}</div>}
                  </td>
                  <td>{rsvp.attending === 'yes' ? <span className="tag green">Attending</span> : <span className="tag gold">Regrets</span>}</td>
                  <td>{rsvp.attending === 'yes' ? rsvp.pax : '—'}</td>
                  <td style={{ maxWidth: 260, fontSize: '0.82rem' }}>{rsvp.note || '—'}</td>
                  <td style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{new Date(rsvp.createdAt).toLocaleString('en-GB')}</td>
                  <td><button type="button" className="danger" onClick={() => remove(rsvp)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty-note">No RSVPs yet — they’ll appear here as soon as guests reply.</p>
      )}
    </section>
  );
}

/* ---------------- Shared admin banner ---------------- */

function ShareBanner({ config, slug }) {
  const [copied, setCopied] = useState(false);
  const publicUrl = `${PUBLIC_SITE_URL || window.location.origin}/r/${slug}`;
  const message = buildShareMessage(config, publicUrl);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="admin-share-banner">
      <div className="admin-share-head">
        <span className="status-eyebrow">Message to share</span>
        <button type="button" className="btn-mini" onClick={copy}>{copied ? 'Copied' : 'Copy message'}</button>
      </div>
      <textarea className="textarea admin-share-text" readOnly rows={5} value={message} />
    </div>
  );
}

/* ---------------- small bits ---------------- */

function StatCard({ num, label, tone }) {
  return (
    <div className={`stat-card${tone ? ` ${tone}` : ''}`}><span className="num">{num}</span>
      <span className="lab">{label}</span>
    </div>
  );
}

/** ISO -> value for datetime-local inputs (treated as SGT wall time). */
function toLocalInput(iso) {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms + 8 * 3600e3); // shift epoch so UTC getters show SGT wall clock
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** datetime-local value -> ISO instant with SGT offset. */
function fromLocalInput(value) {
  if (!value) return '';
  const base = value.length === 16 ? `${value}:00` : value; // normalize to seconds
  return `${base}+08:00`;
}

/** ISO/date -> YYYY-MM-DD for date inputs. */
function toDateInput(value) {
  if (!value) return '';
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return String(value).slice(0, 10);
  const d = new Date(ms + 8 * 3600e3);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
