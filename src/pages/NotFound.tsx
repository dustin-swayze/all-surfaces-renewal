import { Link } from 'react-router-dom';
import { PageIntro } from '../components/site/PageIntro';
import { siteConfig } from '../data/site';

/**
 * Rendered for unknown paths. Prerendered as dist/404.html, which Vercel serves
 * with a real 404 status (no more soft 404s), marked noindex.
 */
export function NotFound() {
  return (
    <PageIntro
      tag="Page not found"
      title={
        <>
          This page <span className="hl">isn&apos;t here</span>
        </>
      }
      lead="The link may be old, or the address may have a typo. These will get you where you were going."
    >
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/" className="btn btn-brand">
          Go to the home page
        </Link>
        <Link to="/gallery" className="btn btn-ghost text-[var(--brand)]">
          See our work
        </Link>
        <a href={siteConfig.tel} className="btn btn-ghost text-[var(--brand)]">
          Call {siteConfig.phone}
        </a>
      </div>
    </PageIntro>
  );
}
