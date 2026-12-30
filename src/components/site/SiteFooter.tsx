import { Link } from 'react-router-dom';
import { MENU, siteConfig } from '../../data/site';
import { keepNames } from '../../lib/keep-names';

/**
 * Footer with the full NAP, identical on every page and in the JSON-LD (local SEO).
 * The links sit in two columns at every width, so a phone's footer is not a
 * screen and more of single links (each still a 44px tap target).
 */
export function SiteFooter() {
  return (
    <footer className="on-dark bg-[var(--brand-dark)] text-[#dfe6ef]">
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-6 px-5 py-10 text-[0.95rem] sm:grid-cols-2 lg:grid-cols-[1.1fr_1.1fr_1.5fr_0.8fr]">
        <div>
          <p className="font-serif text-xl text-white">{siteConfig.name}</p>
          <p className="mt-2">{keepNames(siteConfig.serviceArea)}.</p>
          <p className="mt-1">Johnson City, TN</p>
        </div>
        <div>
          <h2 className="tag">Contact</h2>
          <ul className="mt-2">
            <li>
              <a href={siteConfig.tel} className="tap font-semibold text-white">
                {siteConfig.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${siteConfig.email}`} className="tap break-all underline">
                {siteConfig.email}
              </a>
            </li>
            <li className="mt-1">{siteConfig.hours}</li>
          </ul>
        </div>
        <nav aria-label="Footer">
          <h2 className="tag">Pages</h2>
          <ul className="mt-2 grid grid-cols-2 gap-x-6">
            <li>
              <Link to="/" className="tap">
                Home
              </Link>
            </li>
            {MENU.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="tap">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/quote" className="tap">
                Request a quote
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <h2 className="tag">More</h2>
          <ul className="mt-2 grid grid-cols-2 gap-x-6 lg:grid-cols-1">
            <li>
              <Link to="/leave-review" className="tap">
                Leave a review
              </Link>
            </li>
            <li>
              <a href={siteConfig.facebookUrl} className="tap underline" rel="noreferrer">
                Facebook
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p className="border-t border-white/15 px-5 py-4 text-center text-sm text-[#c9d4e3]">
        © {__BUILD_YEAR__} {siteConfig.name}
      </p>
    </footer>
  );
}
