import Modal from './Modal.jsx';

export default function ThankYouModal({ type, itemTitle, onClose }) {
  const isCash = type === 'paynow';

  return (
    <Modal
      title={isCash ? 'Thank you for your contribution' : 'Thank you for your gift'}
      sub={isCash ? 'Your PayNow contribution has been recorded.' : 'Your gift is on its way to the little one.'}
      onClose={onClose}
    >
      <div className="thankyou-content">
        <div className="thankyou-mark" aria-hidden="true">
          <span className="thankyou-ring" />
          <img src="/cherish-wish-logo.svg?v=wings2" alt="" />
        </div>
        <p className="thankyou-message">
          {isCash
            ? 'Your generosity means so much to the family. They’ll use your contribution toward the registry.'
            : `${itemTitle ? `“${itemTitle}”` : 'Your gift'} will be a lovely surprise for the little one.`}
        </p>
        <p className="thankyou-signoff">With love, Cherish Wish</p>
        <button type="button" className="btn-primary" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
