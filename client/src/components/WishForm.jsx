import { useEffect, useState } from 'react';
import { showBirthdayPredictions, showGenderPredictions } from '../lib/helpers.js';
import { validGuestEmail } from '../lib/guest.js';

export default function WishForm({ config, guest, onSubmitted, onSuccess, onCancel }) {
  const [message, setMessage] = useState('');
  const [name, setName] = useState(guest?.name || '');
  const [email, setEmail] = useState(guest?.email || '');
  const [vote, setVote] = useState(null);
  const [predictedBirthday, setPredictedBirthday] = useState('');
  const [attending, setAttending] = useState('yes');
  const [pax, setPax] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const genderOn = showGenderPredictions(config);
  const birthdayOn = showBirthdayPredictions(config);
  const rsvpOn = !!(config.eventEnabled && config.rsvpEnabled);

  useEffect(() => {
    if (!name && guest?.name) setName(guest.name);
    if (!email && guest?.email) setEmail(guest.email);
  }, [guest?.name, guest?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (event) => {
    event.preventDefault();
    if (rsvpOn && !name.trim()) return setError('Add your name so we know who to expect.');
    if (!validGuestEmail(email)) return setError('Add a valid email address, or leave it blank.');
    setBusy(true);
    setError('');
    try {
      await onSubmitted({
        message: message.trim(),
        name: name.trim(),
        email: email.trim(),
        vote: genderOn ? vote : null,
        predictedBirthday: birthdayOn ? predictedBirthday : '',
        rsvp: rsvpOn ? { attending, pax: attending === 'yes' ? pax : 0 } : null
      });
      setMessage('');
      setName('');
      setEmail('');
      setVote(null);
      setPredictedBirthday('');
      setAttending('yes');
      setPax(1);
      onSuccess?.();
    } catch (err) {
      setError(err.message || 'Your wish didn’t send — please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="wish-form-card inline-wish-form" onSubmit={submit}>
      {onCancel && (
        <button type="button" className="wish-form-close" onClick={onCancel} aria-label="Close wish form">×</button>
      )}

      <label className="field-label" htmlFor="wish-message">Your wish for the baby</label>
      <textarea
        id="wish-message"
        className="textarea wish-textarea"
        placeholder="A blessing, a baby tip, a memory you want to share…"
        maxLength={600}
        required
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <span className="char-count">{message.length}/600</span>

      <span className="field-label">Your name / email</span>
      <div className="guest-identity-grid">
        <input
          id="wish-name"
          className="input"
          placeholder="Your name"
          maxLength={60}
          required={rsvpOn}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Your name"
        />
        <input
          id="wish-email"
          className="input"
          type="email"
          placeholder="Email (optional)"
          maxLength={160}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Your email"
        />
      </div>
      <p className="field-hint">We’ll remember these for your gift or RSVP.</p>

      {(genderOn || birthdayOn) && (
        <fieldset className="prediction-box">
          <legend>Optional — add your guess</legend>
          <p className="prediction-hint">Just for fun, only while the baby is on the way.</p>

          {genderOn && (
            <>
              <span className="field-label">Team Boy or Team Girl?</span>
              <div className="vote-row">
                <button type="button" className={`vote-btn boy ${vote === 'boy' ? 'active-boy' : ''}`}
                  aria-pressed={vote === 'boy'} onClick={() => setVote(vote === 'boy' ? null : 'boy')}>
                  Team Boy
                </button>
                <button type="button" className={`vote-btn girl ${vote === 'girl' ? 'active-girl' : ''}`}
                  aria-pressed={vote === 'girl'} onClick={() => setVote(vote === 'girl' ? null : 'girl')}>
                  Team Girl
                </button>
              </div>
            </>
          )}

          {birthdayOn && (
            <>
              <label className="field-label" htmlFor="wish-birthday">Predict the birthday</label>
              <input
                id="wish-birthday"
                type="date"
                className="input"
                value={predictedBirthday}
                onChange={(e) => setPredictedBirthday(e.target.value)}
              />
            </>
          )}
        </fieldset>
      )}

      {rsvpOn && (
        <fieldset className="prediction-box">
          <legend>Will you be joining us?</legend>
          <p className="prediction-hint">{config.eventTypeLabel || 'the celebration'}</p>
          <div className="vote-row">
            <button type="button" className={`vote-btn rsvp-choice ${attending === 'yes' ? 'active' : ''}`}
              aria-pressed={attending === 'yes'} onClick={() => setAttending('yes')}>
              Yes, we’ll be there
            </button>
            <button type="button" className={`vote-btn rsvp-choice ${attending === 'no' ? 'active' : ''}`}
              aria-pressed={attending === 'no'} onClick={() => setAttending('no')}>
              Sorry, can’t make it
            </button>
          </div>
          {attending === 'yes' && (
            <>
              <label className="field-label" htmlFor="wish-pax">How many of you?</label>
              <input
                id="wish-pax"
                type="number"
                className="input"
                min="1"
                max="20"
                value={pax}
                onChange={(e) => setPax(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}
              />
            </>
          )}
        </fieldset>
      )}

      {error && <div className="error-note">{error}</div>}

      <div className="wish-form-actions">
        <button type="submit" className="wish-submit" disabled={busy || message.trim().length < 2 || (rsvpOn && !name.trim())}>
          {busy ? 'Sending your wish…' : 'Send your wish'}
        </button>
      </div>
    </form>
  );
}
