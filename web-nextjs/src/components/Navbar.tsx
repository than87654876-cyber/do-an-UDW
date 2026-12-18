'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/context/i18n-context';

export function Navbar() {
  const pathname = usePathname();
  const { lang, setLang, t } = useI18n();

  return (
    <header className="web-navbar">
      <Link href="/" className="brand-row">
        <span className="brand-pin">P</span>
        <span className="brand-name">PARKINGO</span>
      </Link>

      <nav className="nav-links">
        <Link href="/" className={`nav-link-btn ${pathname === '/' ? 'active' : ''}`}>
          {t('navHome')}
        </Link>
        <Link
          href="/map"
          className={`nav-link-btn ${pathname.startsWith('/map') || pathname.startsWith('/lots') ? 'active' : ''}`}
        >
          {t('navMap')}
        </Link>
        <Link href="/portal" className={`nav-link-btn ${pathname.startsWith('/portal') ? 'active' : ''}`}>
          {t('navPortal')}
        </Link>
      </nav>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="lang-toggle">
          <button type="button" className={`lang-btn ${lang === 'vi' ? 'active' : ''}`} onClick={() => setLang('vi')}>
            VI
          </button>
          <button type="button" className={`lang-btn ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>
            EN
          </button>
        </div>
        <Link href="/portal" className="btn btn-primary">
          {t('navPortal')}
        </Link>
      </div>
    </header>
  );
}
