import { useCallback, useEffect, useMemo, useState } from 'react';
import { developerApi, setAdminTokenForSlug } from './api.js';
import {
  eventTypeLabel, formatDate, formatDateTime, formatSGD, registryTitle
} from './lib/helpers.js';

export default function DeveloperApp() {
  const api = useMemo(() => developerApi(), []);
  const [token, setTokenState] = useState(() => api.getToken());
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailBusy, setDetailBusy] = useState('');
  const [actionBusy, setActionBusy] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [query, setQuery] = useState('');
  const [suggestedLists, setSuggestedLists] = useState([]);
  const [defaultListId, setDefaultListId] = useState('');
  const [activeListId, setActiveListId] = useState('');
  const [listLabel, setListLabel] = useState('');
  const [newListLabel, setNewListLabel] = useState('');
  const [suggestedEditing, setSuggestedEditing] = useState(null);
  const [suggestedBusy, setSuggestedBusy] = useState(false);
  const [suggestedMsg, setSuggestedMsg] = useState('');

  const load = useCallback(async () => {
    const [res, suggestedRes] = await Promise.all([
      api.registries(),
      api.suggestedLists()
    ]);
    setData(res);
    const lists = suggestedRes.lists || [];
    setSuggestedLists(lists);
    setDefaultListId(suggestedRes.defaultId || lists[0]?.id || '');
    setActiveListId((current) => (lists.some((list) => list.id === current) ? current : lists[0]?.id || ''));
  }, [api]);

  useEffect(() => {
    document.title = 'Cherish Wish Developer';
  }, []);

  useEffect(() => {
    if (!token) return;
    load().catch((err) => {
      api.clearToken();
      setTokenState(null);
      setError(err.message);
    });
  }, [token, load, api]);

  const login = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.login(password);
      setTokenState(api.getToken());
      setPassword('');
      setNotice('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    api.clearToken();
    setTokenState(null);
    setData(null);
    setDetail(null);
    setError('');
  };

  const openDetails = async (slug) => {
    setDetailBusy(slug);
    setError('');
    try {
      const res = await api.registry(slug);
      setDetail(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailBusy('');
    }
  };

  const openAdmin = async (slug) => {
    setActionBusy(slug);
    setError('');
    try {
      const res = await api.impersonate(slug);
      setAdminTokenForSlug(slug, res.token);
      window.location.href = `/r/${encodeURIComponent(slug)}/admin`;
    } catch (err) {
      setError(err.message);
      setActionBusy('');
    }
  };

  const removeRegistry = async (slug) => {
    if (!window.confirm(`Delete the registry /r/${slug}? This cannot be undone.`)) return;
    setActionBusy(slug);
    setError('');
    try {
      await api.removeRegistry(slug);
      if (detail?.registry?.slug === slug) setDetail(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy('');
    }
  };

  const changePassword = async () => {
    setPwMsg('');
    if (newPw.length < 6) return setPwMsg('Developer password must be at least 6 characters.');
    if (newPw !== newPw2) return setPwMsg('The passwords don’t match.');
    try {
      await api.changePassword(newPw);
      api.clearToken();
      setTokenState(null);
      setData(null);
      setDetail(null);
      setNewPw('');
      setNewPw2('');
      setError('');
      setNotice('Developer password changed — sign in again.');
      setPwMsg('');
    } catch (err) {
      setPwMsg(err.message);
    }
  };

  const activeList = suggestedLists.find((list) => list.id === activeListId) || suggestedLists[0] || null;
  const suggested = activeList?.items || [];

  useEffect(() => {
    setListLabel(activeList?.label || '');
    setSuggestedEditing(null);
  }, [activeListId, activeList?.label]);

  const persistLists = async (lists, message, nextDefaultId = defaultListId) => {
    setSuggestedBusy(true);
    setError('');
    setSuggestedMsg('');
    try {
      const res = await api.saveSuggestedLists(lists, nextDefaultId);
      setSuggestedLists(res.lists || lists);
      setDefaultListId(res.defaultId || nextDefaultId);
      if (!(res.lists || lists).some((list) => list.id === activeListId)) {
        setActiveListId((res.lists || lists)[0]?.id || '');
      }
      setSuggestedMsg(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSuggestedBusy(false);
    }
  };

  const persistSuggested = async (items, message) => {
    if (!activeList) return;
    const nextLists = suggestedLists.map((list) => (
      list.id === activeList.id ? { ...list, items } : list
    ));
    await persistLists(nextLists, message);
  };

  const saveListLabel = async () => {
    if (!activeList) return;
    if (!listLabel.trim()) return setSuggestedMsg('Give this standard registry a name.');
    const nextLists = suggestedLists.map((list) => (
      list.id === activeList.id ? { ...list, label: listLabel.trim() } : list
    ));
    await persistLists(nextLists, 'Standard registry name saved.');
  };

  const addSuggestedList = async () => {
    const label = newListLabel.trim() || 'New registry';
    const id = `registry-${Date.now().toString(36)}`;
    const nextLists = [...suggestedLists, { id, label, items: [] }];
    await persistLists(nextLists, 'Standard registry added.');
    setActiveListId(id);
    setNewListLabel('');
  };

  const deleteSuggestedList = async () => {
    if (!activeList) return;
    if (suggestedLists.length <= 1) return setSuggestedMsg('Keep at least one standard registry.');
    if (!window.confirm(`Delete the “${activeList.label}” standard registry? This does not affect existing registries.`)) return;
    const nextLists = suggestedLists.filter((list) => list.id !== activeList.id);
    const nextDefault = activeList.id === defaultListId ? nextLists[0].id : defaultListId;
    await persistLists(nextLists, 'Standard registry deleted.', nextDefault);
    setActiveListId(nextLists[0].id);
  };

  const makeDefaultList = async () => {
    if (!activeList) return;
    await persistLists(suggestedLists, `“${activeList.label}” is now the default for new registries.`, activeList.id);
  };

  const saveSuggestedItem = async () => {
    const draft = suggestedEditing;
    if (!draft?.title?.trim()) return setSuggestedMsg('Add a title for the suggested item.');
    const item = {
      id: draft.id || `suggested-${Date.now()}`,
      title: draft.title.trim(),
      image: (draft.image || '').trim() || null,
      priceSGD: Number(draft.priceSGD) || 0,
      needed: Math.max(1, Number(draft.needed) || 1),
      note: (draft.note || '').trim(),
      link: (draft.link || '').trim() || null,
      category: 'stocking-stuffers'
    };
    const next = draft.id
      ? suggested.map((existing) => (existing.id === draft.id ? item : existing))
      : [...suggested, item];
    await persistSuggested(next, 'Suggested item saved.');
    setSuggestedEditing(null);
  };

  const removeSuggestedItem = async (item) => {
    if (!window.confirm(`Remove “${item.title}” from “${activeList?.label || 'this list'}”?`)) return;
    await persistSuggested(suggested.filter((existing) => existing.id !== item.id), 'Suggested item removed.');
  };

  const moveSuggested = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= suggested.length) return;
    const next = [...suggested];
    [next[index], next[target]] = [next[target], next[index]];
    await persistSuggested(next, 'Suggested list order saved.');
  };

  if (!token) {
    return (
      <main className="admin-login-wrap"><form className="admin-login-card" onSubmit={login}>
          <h1>Cherish Wish Developer</h1>
          <p>Full access to every registry, its wishes, gifts, RSVPs and public URL.</p>
          {notice && <p className="admin-success">{notice}</p>}
          {error && <div className="admin-error">{error}</div>}
          <input type="password" className="input" placeholder="Developer password" value={password}
            onChange={(e) => setPassword(e.target.value)} autoFocus required />
          <button type="submit" className="btn-primary" style={{ marginTop: 14 }} disabled={busy}>{busy ? 'Checking…' : 'Sign in'}
          </button>
          <p className="field-hint">Set <code>DEVELOPER_PASSWORD</code> before first boot, or use the initial default documented in the README and change it here.</p>
          <p className="field-hint"><a href="/">← Back to registry creation</a></p>
        </form>
      </main>
    );
  }

  if (!data) {
    return (
      <main style={{ textAlign: 'center', padding: '160px 20px' }}>
        <p className="card-note">Loading all registries…</p>
      </main>
    );
  }

  const registries = data.registries || [];
  const totals = data.totals || {
    registries: 0, wishes: 0, rsvps: 0, claims: 0, pendingCash: 0,
    giftPercent: 0, giftsTracked: 0, claimedUnits: 0, totalUnits: 0
  };
  const search = query.trim().toLowerCase();
  const filtered = search
    ? registries.filter((registry) => (
      `${registry.title} ${registry.slug} ${registry.config.motherName} ${registry.config.fatherName} ${registry.config.babyName}`
        .toLowerCase().includes(search)
    ))
    : registries;

  return (
    <div className="admin-body"><header className="admin-bar"><span className="brand"><img className="brand-mark brand-mark-logo" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />Cherish Wish <span className="brand-suffix">Developer</span></span>
        <span className="header-spacer" /><a className="admin-top-link" href="/">Create registry</a>
        <button type="button" onClick={logout}>Log out</button>
      </header>

      <div className="wrap dev-wrap">{error && <div className="admin-error">{error}</div>}
        {data.usesDefaultDeveloperPassword && (
          <div className="admin-error">You’re using the default developer password. Change it in the developer password section below.</div>
        )}

        <div className="dev-stats">
          <DevStat num={totals.registries} label="Registries created" />
          <DevStat num={totals.giftsTracked || 0} label="Gifts tracked" sub={`(${totals.giftPercent || 0}% contributed)`} />
          <DevStat num={totals.wishes} label="Wishes collected" />
          <DevStat num={totals.rsvps} label="RSVPs collected" />
        </div>

        <section className="admin-panel">
          <div className="panel-heading-row">
            <h2>Standard registry configs</h2>
            <button type="button" className="btn-mini" disabled={!activeList}
              onClick={() => setSuggestedEditing({ title: '', link: '', image: '', priceSGD: 10, needed: 1, note: '' })}>
              + Add item
            </button>
          </div>
          <p className="admin-intro">These lists power the Suggested list option and the recommendations shown in registry admin. Add one for each type of registry you support.</p>

          <div className="dev-list-controls">
            <div>
              <label className="field-label" htmlFor="dev-list">Standard registry</label>
              <select id="dev-list" className="select" value={activeList?.id || ''} onChange={(e) => { setSuggestedMsg(''); setActiveListId(e.target.value); }}>
                {suggestedLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.label} ({list.items?.length || 0} items){list.id === defaultListId ? ' · default' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="dev-list-new">
              <label className="field-label" htmlFor="dev-new-list">New config</label>
              <div className="upload-row">
                <input id="dev-new-list" className="input" placeholder="e.g. Housewarming" value={newListLabel}
                  onChange={(e) => setNewListLabel(e.target.value)} />
                <button type="button" className="btn-mini" onClick={addSuggestedList} disabled={suggestedBusy}>+ Add config</button>
              </div>
            </div>
          </div>

          {activeList && (
            <div className="dev-list-label-row">
              <input className="input" aria-label="Config name" value={listLabel}
                onChange={(e) => setListLabel(e.target.value)} />
              <button type="button" className="btn-mini" onClick={saveListLabel} disabled={suggestedBusy}>Save name</button>
              <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem' }}
                onClick={makeDefaultList} disabled={suggestedBusy || defaultListId === activeList.id}>
                {defaultListId === activeList.id ? 'Default config' : 'Make default'}
              </button>
              <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem', color: 'var(--berry)' }}
                onClick={deleteSuggestedList} disabled={suggestedBusy || suggestedLists.length <= 1}>
                Delete config
              </button>
            </div>
          )}

          {suggestedMsg && <p className="admin-success">{suggestedMsg}</p>}

          {suggestedEditing && (
            <div className="dev-suggested-form">
              <div className="form-grid">
                <div><label className="field-label" htmlFor="sg-title">Item name *</label><input id="sg-title" className="input" value={suggestedEditing.title || ''} onChange={(e) => setSuggestedEditing({ ...suggestedEditing, title: e.target.value })} /></div>
                <div><label className="field-label" htmlFor="sg-price">Unit value (SGD)</label><input id="sg-price" type="number" min="0" step="0.01" className="input" value={suggestedEditing.priceSGD ?? ''} onChange={(e) => setSuggestedEditing({ ...suggestedEditing, priceSGD: e.target.value })} /></div>
                <div><label className="field-label" htmlFor="sg-needed">Quantity</label><input id="sg-needed" type="number" min="1" className="input" value={suggestedEditing.needed ?? 1} onChange={(e) => setSuggestedEditing({ ...suggestedEditing, needed: e.target.value })} /></div>
                <div><label className="field-label" htmlFor="sg-link">Product URL</label><input id="sg-link" className="input" placeholder="https://…" value={suggestedEditing.link || ''} onChange={(e) => setSuggestedEditing({ ...suggestedEditing, link: e.target.value })} /></div>
                <div><label className="field-label" htmlFor="sg-image">Image URL</label><input id="sg-image" className="input" placeholder="https://…" value={suggestedEditing.image || ''} onChange={(e) => setSuggestedEditing({ ...suggestedEditing, image: e.target.value })} /></div>
                <div style={{ gridColumn: '1 / -1' }}><label className="field-label" htmlFor="sg-note">Note shown on the card</label><textarea id="sg-note" className="textarea" value={suggestedEditing.note || ''} onChange={(e) => setSuggestedEditing({ ...suggestedEditing, note: e.target.value })} /></div>
              </div>
              <div className="dev-suggested-actions">
                <button type="button" className="btn-mini" onClick={saveSuggestedItem} disabled={suggestedBusy}>{suggestedBusy ? 'Saving…' : 'Save item'}</button>
                <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem' }} onClick={() => setSuggestedEditing(null)}>Cancel</button>
              </div>
            </div>
          )}

          {suggested.length ? (
            <div className="table-scroll"><table className="admin-table"><thead><tr><th>#</th><th>Item</th><th>Unit value</th><th>Quantity</th><th>Links</th><th></th></tr></thead>
                <tbody>
                  {suggested.map((item, index) => (
                    <tr key={item.id}>
                      <td>{index + 1}</td>
                      <td><strong>{item.title}</strong>{item.note && <div className="dev-sub">{item.note}</div>}</td>
                      <td>{formatSGD(item.priceSGD)}</td>
                      <td>×{item.needed || 1}</td>
                      <td className="dev-sub">{item.link ? 'Product' : '—'}{item.image ? ' · Image' : ''}</td>
                      <td className="dev-actions">
                        <button type="button" title="Move up" onClick={() => moveSuggested(index, -1)}>↑</button>
                        <button type="button" title="Move down" onClick={() => moveSuggested(index, 1)}>↓</button>
                        <button type="button" onClick={() => setSuggestedEditing({ ...item })}>Edit</button>
                        <button type="button" className="danger" onClick={() => removeSuggestedItem(item)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-note">No suggested items yet. Add the first one above.</p>
          )}
        </section>

        <section className="admin-panel"><div className="panel-heading-row"><h2>All registries</h2>
            <a className="btn-mini" href="/" style={{ textDecoration: 'none' }}>+ New registry</a>
          </div>

          {registries.length > 0 && (
            <input className="input dev-search" placeholder="Search by family, baby or URL…"
              value={query} onChange={(e) => setQuery(e.target.value)} />
          )}

          {filtered.length ? (
            <div className="table-scroll"><table className="admin-table dev-table"><thead>
                  <tr>
                    <th>Registry</th><th>URL</th><th>Phase</th><th>Event</th><th>Access</th>
                    <th>Activity</th><th>Created</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((registry) => (
                    <tr key={registry.slug}>
                      <td><strong>{registry.title}</strong>
                        <div className="dev-sub">{registry.config.motherName || '—'} &amp; {registry.config.fatherName || '—'}</div>
                      </td>
                      <td><a className="dev-url" href={`/r/${encodeURIComponent(registry.slug)}`}>/r/{registry.slug}</a></td>
                      <td>{registry.config.mode === 'born' ? 'Just born' : 'Expecting'}</td>
                      <td>{registry.config.eventEnabled ? (
                          <>
                            <div>{eventTypeLabel(registry.config.eventType)}</div>
                            <div className="dev-sub">{formatDate(registry.config.eventDate)}</div>
                          </>
                        ) : <span className="dev-sub">No event</span>}
                      </td>
                      <td>{registry.locked ? <span className="tag gold">Private</span> : <span className="tag green">Public</span>}</td>
                      <td><div className="dev-activity">{registry.counts.wishes} wishes · {registry.counts.rsvps} RSVPs · {registry.counts.claims} contributions</div>
                        <div className="dev-sub">{registry.counts.items} gift cards</div>
                      </td>
                      <td className="dev-sub">{formatDate(registry.createdAt)}</td>
                      <td className="dev-actions"><button type="button" onClick={() => openDetails(registry.slug)} disabled={detailBusy === registry.slug}>
                          {detailBusy === registry.slug ? '…' : 'Details'}
                        </button>
                        <button type="button" onClick={() => openAdmin(registry.slug)} disabled={actionBusy === registry.slug}>
                          {actionBusy === registry.slug ? '…' : 'Open admin'}
                        </button>
                        <button type="button" className="danger" onClick={() => removeRegistry(registry.slug)} disabled={actionBusy === registry.slug}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-note">{registries.length
                ? 'No registries match that search.'
                : <>No registries yet. <a href="/">Create the first one →</a></>}
            </p>
          )}
        </section>

        {detail && (
          <RegistryDetail detail={detail} onClose={() => setDetail(null)} onAdmin={() => openAdmin(detail.registry.slug)} />
        )}

        <section className="admin-panel"><h2>Developer password</h2>
          <p className="admin-intro">This protects the overview of every registry. You’ll be signed out after changing it.</p>
          <div className="inline-fields"><input type="password" className="input" placeholder="New developer password (min 6 chars)" value={newPw}
              onChange={(e) => setNewPw(e.target.value)} style={{ maxWidth: 280 }} />
            <input type="password" className="input" placeholder="Confirm new password" value={newPw2}
              onChange={(e) => setNewPw2(e.target.value)} style={{ maxWidth: 220 }} />
            <button type="button" className="btn-mini" disabled={newPw.length < 6 || newPw !== newPw2} onClick={changePassword}>Change</button>
          </div>
          {pwMsg && <p className="field-hint" style={{ color: 'var(--berry)' }}>{pwMsg}</p>}
        </section>
      </div>
    </div>
  );
}

function DevStat({ num, label, sub }) {
  return (
    <div className="stat-card"><span className="num">{num}</span>
      <span className="lab">{label}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

function RegistryDetail({ detail, onClose, onAdmin }) {
  const { registry, summary } = detail;
  const title = registryTitle(registry.config);
  const itemById = Object.fromEntries(registry.items.map((i) => [i.id, i]));
  const config = registry.config;
  const wishRows = [
    ...registry.wishes.map((wish) => ({ ...wish, source: 'wish' })),
    ...registry.claims
      .filter((claim) => claim.wish)
      .map((claim) => ({
        id: `claim-${claim.id}`,
        name: claim.guestName,
        message: claim.wish,
        vote: claim.teamVote,
        predictedBirthday: claim.predictedBirthday,
        createdAt: claim.createdAt,
        source: 'claim'
      }))
  ].sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));

  return (
    <section className="admin-panel dev-detail"><div className="panel-heading-row"><div>
          <span className="status-eyebrow">Full overview</span>
          <h2>{title}</h2>
          <p className="admin-intro" style={{ margin: 0 }}>/r/{registry.slug} · {registry.locked ? 'Private' : 'Public'} · created {formatDate(registry.createdAt)}
          </p>
        </div>
        <div className="dev-actions"><button type="button" className="btn-mini" onClick={onAdmin}>Open admin</button>
          <button type="button" className="btn-ghost" style={{ padding: '7px 13px', fontSize: '0.82rem' }} onClick={onClose}>Close</button>
        </div>
      </div>

      <div className="dev-stats dev-stats-small"><DevStat num={summary.counts.wishes} label="Wishes" />
        <DevStat num={summary.counts.rsvps} label="RSVPs" />
        <DevStat num={summary.counts.attending} label="Guests attending" />
        <DevStat num={summary.counts.claims} label="Contributions" />
        <DevStat num={formatSGD(summary.counts.pendingCash)} label="Pending cash" />
      </div>

      <div className="dev-kv"><div><span>Parents</span><strong>{config.motherName || '—'} &amp; {config.fatherName || '—'}</strong></div>
        <div><span>Baby</span><strong>{config.babyName || '—'}</strong></div>
        <div><span>Phase</span><strong>{config.mode === 'born' ? 'Just born' : 'Expecting'}</strong></div>
        <div><span>Theme colour</span><strong className="theme-color-value"><span className="theme-color-dot" style={{ background: config.themeColor }} />{config.themeColor}</strong></div>
        <div><span>{config.mode === 'born' ? 'Birthday' : 'Due date'}</span><strong>{formatDate(config.mode === 'born' ? config.birthDate : config.dueDate)}</strong></div>
        <div><span>Event</span><strong>{config.eventEnabled ? eventTypeLabel(config.eventType) : 'None'}</strong></div>
        <div><span>Event date</span><strong>{config.eventEnabled ? (config.eventDate ? formatDateTime(config.eventDate) : 'TBC') : '—'}</strong></div>
        <div><span>RSVP</span><strong>{config.rsvpEnabled ? 'Open' : 'Closed'}</strong></div>
        <div><span>Guesses</span><strong>{[config.genderPredictionsEnabled && 'Boy / Girl', config.birthdayPredictionsEnabled && 'Birthday'].filter(Boolean).join(' · ') || 'Off'}</strong></div>
        <div><span>Guest password</span><strong>{registry.locked ? 'Set' : 'None'}</strong></div>
        <div><span>Contact</span><strong>{config.contact || '—'}</strong></div>
        <div><span>PayNow</span><strong>{config.paynowQR ? 'QR added' : config.paynowPhone ? config.paynowPhone : '—'}</strong></div>
      </div>

      <h3 className="admin-subhead">Gift cards</h3>
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>Item</th><th>Unit value</th><th>Qty</th></tr></thead>
          <tbody>
            {registry.items.map((item) => (
              <tr key={item.id}>
                <td><strong>{item.title}</strong>{item.permanent && <span className="tag gold" style={{ marginLeft: 6 }}>Surprise</span>}</td>
                <td>{item.priceSGD ? formatSGD(item.priceSGD) : '—'}</td>
                <td>×{item.needed || 1}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="admin-subhead">Contributions</h3>
      {registry.claims.length ? (
        <div className="table-scroll"><table className="admin-table"><thead><tr><th>From</th><th>Item</th><th>Gifted</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {[...registry.claims].sort((a, b) => a.createdAt > b.createdAt ? -1 : 1).map((claim) => (
                <tr key={claim.id}>
                  <td>{claim.guestName || 'anonymous'}</td>
                  <td>{itemById[claim.itemId]?.title || claim.itemId}</td>
                  <td>{claim.path === 'A' ? `Brought ×${claim.qty}` : `PayNow ${formatSGD(claim.cashAmount)}`}</td>
                  <td>{claim.status}</td>
                  <td className="dev-sub">{new Date(claim.createdAt).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="empty-note">No contributions yet.</p>}

      <h3 className="admin-subhead">Wishes</h3>
      {wishRows.length ? (
        <div className="table-scroll"><table className="admin-table"><thead><tr><th>From</th><th>Wish</th><th>Prediction</th><th>Date</th></tr></thead>
            <tbody>
              {wishRows.map((wish) => (
                <tr key={wish.id}>
                  <td>{wish.name || 'A little secret'}{wish.source === 'claim' && <span className="tag gold" style={{ marginLeft: 6 }}>Gift wish</span>}</td>
                  <td>{wish.message}</td>
                  <td className="dev-sub">{wish.vote ? (wish.vote === 'boy' ? 'Team Boy' : 'Team Girl') : '—'}
                    {wish.predictedBirthday ? ` · Predict Birthday: ${formatDate(wish.predictedBirthday)}` : ''}
                  </td>
                  <td className="dev-sub">{new Date(wish.createdAt).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="empty-note">No wishes yet.</p>}

      <h3 className="admin-subhead">RSVPs</h3>
      {registry.rsvps.length ? (
        <div className="table-scroll"><table className="admin-table"><thead><tr><th>Name</th><th>Attending</th><th>Pax</th><th>Note</th><th>Date</th></tr></thead>
            <tbody>
              {[...registry.rsvps].sort((a, b) => a.createdAt > b.createdAt ? -1 : 1).map((rsvp) => (
                <tr key={rsvp.id}>
                  <td>{rsvp.name}</td>
                  <td>{rsvp.attending === 'yes' ? 'Yes' : 'No'}</td>
                  <td>{rsvp.attending === 'yes' ? rsvp.pax : '—'}</td>
                  <td className="dev-sub">{rsvp.note || '—'}</td>
                  <td className="dev-sub">{new Date(rsvp.createdAt).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="empty-note">No RSVPs yet.</p>}
    </section>
  );
}
