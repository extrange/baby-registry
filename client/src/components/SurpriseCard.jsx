export default function SurpriseCard({ item, onContribute, onPick }) {
  return (
    <article className="surprise-card">
      <div className="surprise-mark" aria-hidden="true">
        <span>CW</span>
        <em>Surprise</em>
      </div>
      <div className="surprise-copy">
        <span className="surprise-eyebrow">The permanent card · always open</span>
        <h3>{item.title}</h3>
        <p>{item.note || 'Prefer to choose something yourself? Every little surprise is welcome.'}</p>
        <div className="surprise-actions">
          <button type="button" className="btn-gift" onClick={onContribute}>Chip in via PayNow</button>
          <button type="button" className="btn-ghost" onClick={onPick}>I’ll pick a surprise</button>
        </div>
      </div>
    </article>
  );
}
