import { useState } from 'react';

export default function PasswordGate({ meta, onUnlock, busy, error }) {
  const [password, setPassword] = useState('');

  const submit = (event) => {
    event.preventDefault();
    onUnlock(password);
  };

  return (
    <main className="gate-wrap">
      <div className="gate-card">
        <img className="gate-icon" src="/cherish-wish-logo.svg?v=wings2" alt="" aria-hidden="true" />
        <p className="hero-kicker">Private registry</p>
        <h1>{meta?.title || 'A collection of cherished wishes'}</h1>
        <p className="gate-sub">
          This registry is protected. Enter the guest password to view the wishes and gift list.
        </p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="gate-password">Guest password</label>
          <input
            id="gate-password"
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            required
          />
          {error && <div className="error-note">{error}</div>}
          <button type="submit" className="btn-primary gate-submit" disabled={busy || !password}>
            {busy ? 'Opening…' : 'Open registry'}
          </button>
        </form>
        <a href="/" className="gate-back">Create your own registry →</a>
      </div>
    </main>
  );
}
