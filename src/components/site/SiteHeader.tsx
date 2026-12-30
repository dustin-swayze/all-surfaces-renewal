import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { MENU, NAV, siteConfig } from '../../data/site';

/**
 * Not sticky on purpose: a fixed header can hide the focused element
 * (WCAG 2.4.11); phones get the bottom call/quote bar instead. Below `lg` the
 * links sit in a native <details> menu, which works before JavaScript loads and
 * closes on navigation and on Escape.
 */
export function SiteHeader() {
  const { pathname } = useLocation();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [pathname]);

  // A link to the page already open doesn't change the address, so the menu closes
  // on the tap itself as well.
  function onMenuClick(e: MouseEvent<HTMLElement>) {
    if (menu.current && (e.target as HTMLElement).closest('a')) menu.current.open = false;
  }

  function onMenuKey(e: KeyboardEvent<HTMLDetailsElement>) {
    if (e.key === 'Escape' && menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector('summary')?.focus();
    }
  }

  return (
    <header className="site-header">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-2">
        <Link to="/" className="inline-flex min-h-11 items-center" aria-current={pathname === '/' ? 'page' : undefined}>
          <img
            src="/images/logo-180.webp"
            srcSet="/images/logo-180.webp 180w, /images/logo-360.webp 360w"
            sizes="90px"
            alt={`${siteConfig.name}, home`}
            width={405}
            height={217}
            className="h-12 w-auto rounded-[3px]"
          />
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} className="nav-link">
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <a href={siteConfig.tel} className="btn btn-ghost hidden text-[var(--brand)] md:inline-flex">
            {siteConfig.phone}
          </a>
          <NavLink to="/quote" className="btn btn-brand hidden lg:inline-flex">
            Get a quote
          </NavLink>
          <details ref={menu} onKeyDown={onMenuKey} className="menu lg:hidden">
            <summary className="btn btn-ghost text-[var(--brand)]">
              <span className="when-closed">Menu</span>
              <span className="when-open">Close</span>
            </summary>
            <nav aria-label="Main" className="menu-panel" onClick={onMenuClick}>
              <ul>
                <li>
                  <NavLink to="/" end>
                    Home
                  </NavLink>
                </li>
                {MENU.map((n) => (
                  <li key={n.to}>
                    <NavLink to={n.to}>{n.label}</NavLink>
                  </li>
                ))}
                <li>
                  <NavLink to="/quote">Request a quote</NavLink>
                </li>
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
