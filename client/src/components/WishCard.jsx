import { useState } from 'react';
import { assetUrl } from '../api.js';
import { formatUnitPrice, isFull, remainingUnits } from '../lib/helpers.js';

export default function WishCard({ item, claimed, onGift }) {
  const [imgOk, setImgOk] = useState(true);
  const full = isFull(item) || claimed;
  const remaining = remainingUnits(item);
  const needed = Number(item.needed) || 1;
  const value = item.wildcard ? 'Any amount' : formatUnitPrice(item);
  const fallbackLetter = item.wildcard ? 'S' : (item.title || 'CW').trim().charAt(0).toUpperCase();
  const imageSrc = assetUrl(item.image);

  return (
    <article className={`gift-card ${full ? 'locked' : ''} ${item.wildcard ? 'wildcard' : ''}`}>
      {value && <span className="card-price-chip">{value}</span>}
      <div className="card-media">
        {item.image && imgOk ? (
          item.link ? (
            <a className="card-media-link" href={item.link} target="_blank" rel="noopener noreferrer" aria-label={`View ${item.title}`}>
              <img src={imageSrc} alt={item.title} loading="lazy" onError={() => setImgOk(false)} />
            </a>
          ) : (
            <img src={imageSrc} alt={item.title} loading="lazy" onError={() => setImgOk(false)} />
          )
        ) : (
          <span className="media-fallback" aria-hidden="true">{fallbackLetter}</span>
        )}
      </div>
      <div className="card-body">
        <h3 className="card-title">{item.title}</h3>
        {item.note && <p className="card-note">{item.note}</p>}
        {item.wildcard ? (
          <p className="card-note">Chip in any amount and we’ll choose something lovely, or pick a surprise yourself.</p>
        ) : needed > 1 ? (
          <div className="card-meta-row">
            <span className="card-qty">{remaining} of {needed} available</span>
          </div>
        ) : null}
        <button
          className="btn-gift"
          disabled={full}
          onClick={() => onGift(item)}
          aria-label={full ? `${item.title} is already gifted` : item.wildcard ? 'Open the Surprise Us contribution' : `Gift ${item.title}`}
        >
          {full ? 'Gifted' : item.wildcard ? 'Surprise Us' : 'Gift This'}
        </button>
      </div>
    </article>
  );
}
