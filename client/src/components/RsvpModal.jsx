import { useState } from 'react';
import Modal from './Modal.jsx';
import { formatDateTime } from '../lib/helpers.js';
import { validGuestEmail } from '../lib/guest.js';

export default function RsvpModal({ config, guest, onClose, onSubmitted }) {
  const [name, setName] = useState(guest?.name || '');
  const [email, setEmail] = useState(guest?.email || '');
  const [attending, setAttending] = useState('yes');
  const [pax, setPax] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    if (!validGuestEmail(email)) {
      setBusy(false);
      return setError('Add a valid email address, or leave it blank.');
    }
    try {
      await onSubmitted({ name: name.trim(), email: email.trim(), attending, pax: attending === 'yes' ? pax : 0, note: note.trim() });
      onClose();
    } catch (err) {
      setError(err.message || 'RSVP didn’t send — please try again.');
    } finally {
      setBusy(false);
    }
  };

  const when = config.eventDate ? formatDateTime(config.eventDate) : 'Date to be confirmed';

  return (
    <Modal
      title={`RSVP — ${config.eventTypeLabel || 'the celebration'}`}
      sub={`${when}${config.eventLocation ? ` · ${config.eventLocation}` : ''}`}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <span className="field-label">Your name / email</span>
        <div className="guest-identity-grid">
          <input id="rsvp-name" className="input" required maxLength={80} value={name}
            onChange={(e) => setName(e.target.value)} placeholder="Your name" autoFocus aria-label="Your name" />
          <input id="rsvp-email" className="input" type="email" maxLength={160} value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" aria-label="Your email" />
        </div>

        <span className="field-label">Can you make it?</span>
        <div className="radio-row">
          <button type="button" className={`radio-card ${attending === 'yes' ? 'active' : ''}`}
            aria-pressed={attending === 'yes'} onClick={() => setAttending('yes')}>
            Yes, we’ll be there
          </button>
          <button type="button" className={`radio-card ${attending === 'no' ? 'active' : ''}`}
            aria-pressed={attending === 'no'} onClick={() => setAttending('no')}>
            Sorry, can’t make it
          </button>
        </div>

        {attending === 'yes' && (
          <>
            <label className="field-label" htmlFor="rsvp-pax">How many of you?</label>
            <input id="rsvp-pax" type="number" className="input" min="1" max="20" value={pax}
              onChange={(e) => setPax(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} />
          </>
        )}

        <label className="field-label" htmlFor="rsvp-note">A little note (optional)</label>
        <textarea id="rsvp-note" className="textarea" maxLength={300} value={note}
          onChange={(e) => setNote(e.target.value)} placeholder="Anything we should know?" />

        {error && <div className="error-note">{error}</div>}

        <div className="modal-actions">
          <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>
            {busy ? 'Sending…' : attending === 'yes' ? 'Count us in' : 'Send our love'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
