import { Link } from 'react-router-dom';
import { siteConfig } from '../../data/site';

/**
 * Phones only: call and quote always one tap away. scroll-padding-bottom in
 * index.css keeps a focused field from hiding under it (WCAG 2.4.11).
 */
export function MobileBar() {
  return (
    <nav aria-label="Call or get a quote" className="mobile-bar">
      <a href={siteConfig.tel} className="btn btn-main">
        Call now
      </a>
      <Link to="/quote" className="btn btn-ghost bg-white text-[var(--brand)]">
        Get a quote
      </Link>
    </nav>
  );
}
