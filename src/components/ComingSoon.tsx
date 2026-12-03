import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import '../styles/page-state.css';

export function ComingSoon({
  title,
  body,
  icon = 'sparkle',
  relatedLabel = 'Search Hub',
  relatedHref = '/search',
}: {
  title: string;
  body: string;
  icon?: IconName;
  relatedLabel?: string;
  relatedHref?: string;
}) {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    try {
      const waitlist = JSON.parse(localStorage.getItem('nocturne_waitlist') || '[]');
      localStorage.setItem('nocturne_waitlist', JSON.stringify([...waitlist, { email, feature: title, date: new Date().toISOString() }]));
      setSubmitted(true);
    } catch {}
  }

  return (
    <div className="coming-soon-container">
      <div className="coming-soon-mockup" aria-hidden="true" />
      <span className="page-state__icon"><Icon name={icon} size={32} /></span>
      <h1 className="t-h1 coming-soon__title">{title}</h1>
      <p className="t-body coming-soon__soon">Coming in v0.4</p>
      <div className="coming-soon-progress">
        <div className="coming-soon-progress__bar" />
      </div>
      <p className="coming-soon__body">{body}</p>
      {submitted ? (
        <p className="coming-soon__ok" role="status" aria-live="polite">You&apos;re on the waitlist!</p>
      ) : (
        <form onSubmit={handleSubmit} className="coming-soon-waitlist">
          <input
            type="email"
            aria-label="Email address for early access"
            placeholder="Enter your email for early access…"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button type="submit" className="btn btn--primary coming-soon__submit">Join waitlist</button>
        </form>
      )}
      <div className="coming-soon__related">
        <Link to={relatedHref} className="btn btn--ghost coming-soon__related-link">
          Explore {relatedLabel} instead <Icon name="arrow-right" size={14} />
        </Link>
      </div>
    </div>
  );
}
