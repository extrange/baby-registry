import { useState } from 'react';
import Modal from './Modal.jsx';
import { assetUrl } from '../api.js';
import { defaultPayNowAmount, formatSGD, remainingUnits } from '../lib/helpers.js';
import { validGuestEmail } from '../lib/guest.js';

export default function GiftModal({ item, config, guest, initialPath, onClose, onSubmitted }) {
  const isWild = !!item.wildcard;
  const configuredDefault = Math.max(1, Number(config.paynowDefaultAmount) || 10);
  const estimatedTotal = (Number(item.priceSGD) || 0) * (Number(item.needed) || 1);
  const claimedValue = (Number(item.priceSGD) || 0) * (Number(item.claimedUnits) || 0);
  const remainingDollars = isWild ? Infinity : Math.max(0, estimatedTotal - claimedValue - (Number(item.funded) || 0));
  const suggestedAmount = isWild ? configuredDefault : defaultPayNowAmount(item);
  const [path, setPath] = useState(initialPath === 'B' ? 'B' : 'A');
  const [qty, setQty] = useState(1);
  const [cashAmount, setCashAmount] = useState(String(suggestedAmount));
  const [guestName, setGuestName] = useState(guest?.name || '');
  const [guestEmail, setGuestEmail] = useState(guest?.email || '');
  const [giftNote, setGiftNote] = useState('');
  const [buyElsewhere, setBuyElsewhere] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const remainingU = remainingUnits(item);
  const quickAmounts = isWild ? [10, 20, 50] : [];

  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(config.paynowPhone || '');
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch { /* clipboard unavailable */ }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    if (!validGuestEmail(guestEmail)) {
      setBusy(false);
      return setError('Add a valid email address, or leave it blank.');
    }
    try {
      if (path === 'A') {
        await onSubmitted({
          itemId: item.id, path: 'A', qty, buyElsewhere,
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          giftNote: isWild ? giftNote.trim() : ''
        });
      } else {
        await onSubmitted({
          itemId: item.id, path: 'B', cashAmount: Number(cashAmount),
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          giftNote: isWild ? giftNote.trim() : ''
        });
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Something went wrong — please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={isWild ? item.title : `Gift: ${item.title}`}
      sub={isWild
        ? item.note || 'Chip in any amount, or choose a surprise yourself.'
        : (item.note || 'Choose how you’d like to gift this.')}
      onClose={onClose}
    >
      <span className="field-label">How would you like to gift?</span>
      <div className="radio-row">
        <button type="button" className={`radio-card ${path === 'A' ? 'active' : ''}`} onClick={() => setPath('A')}
          aria-pressed={path === 'A'}>
          {isWild ? 'I’ll pick a surprise' : 'I’ll buy & bring it'}
        </button>
        <button type="button" className={`radio-card ${path === 'B' ? 'active' : ''}`}
          onClick={() => setPath('B')}
          aria-pressed={path === 'B'}>
          Chip in via PayNow
        </button>
      </div>

      {path === 'A' && (
        <div style={{ marginTop: 16 }}>
          {isWild ? (
            <p className="card-note" style={{ margin: '0 0 12px' }}>
              Lovely! Bring any baby toy, book, outfit or little essential you love. Every surprise is welcome.
            </p>
          ) : item.link ? (
            <a className="btn-ghost" href={item.link} target="_blank" rel="noopener noreferrer"
              style={{ display: 'inline-block', textDecoration: 'none', border: '1.5px solid var(--gold)', color: 'var(--gold-deep)', background: 'var(--gold-mist)' }}>
              Shop it directly (opens in a new tab)
            </a>
          ) : (
            <p className="card-note" style={{ margin: '0 0 12px' }}>No store link for this one — bring it from wherever you love!</p>
          )}

          {!isWild && (
            <label className="check-row">
              <input type="checkbox" checked={buyElsewhere} onChange={(e) => setBuyElsewhere(e.target.checked)} />
              <span>I’ll source / buy this elsewhere too (still counts toward the gift!)</span>
            </label>
          )}

          {isWild && (
            <div style={{ marginTop: 12 }}>
              <label className="field-label" htmlFor="gift-surprise-note">What are you getting us? (optional)</label>
              <textarea
                id="gift-surprise-note"
                className="textarea"
                rows={3}
                maxLength={300}
                value={giftNote}
                onChange={(e) => setGiftNote(e.target.value)}
                placeholder="A book, a little outfit, or anything you love…"
              />
            </div>
          )}

          {!isWild && remainingU > 0 && (Number(item.needed) || 1) > 1 && (
            <>
              <span className="field-label">How many are you gifting?</span>
              <div className="qty-input-row">
                <input
                  type="number"
                  className="input"
                  min="1"
                  max={remainingU}
                  value={Math.min(qty, remainingU)}
                  aria-label="Quantity to gift"
                  onChange={(e) => setQty(Math.min(remainingU, Math.max(1, Number(e.target.value) || 1)))}
                />
                <span className="field-hint">{remainingU} available</span>
              </div>
            </>
          )}
        </div>
      )}

      {path === 'B' && (
        <div style={{ marginTop: 16 }}>
          <p className="card-note" style={{ margin: '0 0 12px', fontStyle: 'normal', fontFamily: 'var(--font-body)', color: 'var(--muted)' }}>
            Send your PayNow contribution, then confirm below so the parents can record it.
          </p>

          <div className="paynow-panel">
            {config.paynowQR ? (
              <img className="paynow-qr" src={assetUrl(config.paynowQR)} alt="PayNow QR code" />
            ) : config.paynowPhone ? (
              <div className="paynow-phone-card">
                <span>PayNow number</span>
                <strong>{config.paynowPhone}</strong>
                <button type="button" className="btn-ghost" onClick={copyPhone}>
                  {copiedPhone ? 'Copied' : 'Copy number'}
                </button>
              </div>
            ) : (
              <div className="paynow-qr-missing">Use the PayNow details you already have from the parents.</div>
            )}
            <div>
              <span className="field-label" style={{ marginTop: 0 }}>PayNow</span>
              <p style={{ fontSize: '0.82rem', color: 'var(--muted)', margin: '0 0 6px' }}>
                {config.paynowQR
                  ? 'Scan the QR code'
                  : config.paynowPhone ? 'Copy the number and send via your bank or PayNow app' : 'Send to the parents’ PayNow number'} to contribute.
              </p>
              <p style={{ fontSize: '0.78rem', color: 'var(--muted)', margin: 0 }}>
                Contributions are recorded for the parents.
              </p>
            </div>
          </div>

          <div className="cash-summary">
            <span>{isWild ? 'Any amount helps' : `Estimated gift value ${formatSGD(estimatedTotal)}`}</span>
            {!isWild && (Number(item.funded) || 0) > 0 && remainingDollars > 0 && (
              <span className="cash-remaining">{formatSGD(remainingDollars)} still needed</span>
            )}
          </div>

          <span className="field-label">Amount you’re sending</span>
          <input type="number" className="input" min="1" step="10" placeholder="e.g. 20" value={cashAmount}
            onChange={(e) => setCashAmount(e.target.value)} />
          {isWild && (
            <div className="quick-cash-row">
              {quickAmounts.map((amount) => (
                <button key={amount} type="button" className={`chip ${Number(cashAmount) === amount ? 'active' : ''}`}
                  onClick={() => setCashAmount(String(amount))}>
                  ${amount}
                </button>
              ))}
            </div>
          )}

          <p style={{ fontSize: '0.78rem', color: 'var(--muted)', margin: '8px 0 0', fontStyle: 'italic' }}>
            Your contribution will be recorded for the parents. Thank you.
          </p>
        </div>
      )}

      <span className="field-label">Your name / email</span>
      <div className="guest-identity-grid">
        <input
          id="gift-name"
          className="input"
          maxLength={80}
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
          placeholder="Your name"
          aria-label="Your name"
        />
        <input
          id="gift-email"
          className="input"
          type="email"
          maxLength={160}
          value={guestEmail}
          onChange={(e) => setGuestEmail(e.target.value)}
          placeholder="Email (optional)"
          aria-label="Your email"
        />
      </div>
      <p className="field-hint">So we can send your confirmation and keep the family updated.</p>

      {error && <div className="error-note">{error}</div>}
      {busy ? (
        <p style={{ textAlign: 'center', color: 'var(--muted)', fontStyle: 'italic' }}>Sending it over…</p>
      ) : (
        <div className="modal-actions">
          <button type="button" className="btn-primary" onClick={submit}
            disabled={path === 'B' && !(Number(cashAmount) > 0)}>
            {path === 'A' ? (isWild ? 'Count me in' : 'Gift This') : 'I’ve Sent via PayNow!'}
          </button>
        </div>
      )}
    </Modal>
  );
}
