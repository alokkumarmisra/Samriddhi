import React, { useEffect, useRef, useState } from 'react';
import { Menu, Phone, Smartphone, X } from 'lucide-react';
import { mediaAssetLookup } from '../../data/tourMedia';
import { parsePhoneEntries } from '../../utils/websiteCatalog';
import { PWAInstallButton } from '../../pwa/PWAInstallPrompt';

export type PublicPage = 'home' | 'packages' | 'about' | 'contact' | 'calculator';

interface WebsiteHeaderProps {
  currentPage: PublicPage;
  contactPhone: string;
  onNavigate: (page: PublicPage) => void;
  onBookNow: () => void;
  onOpenEmulator?: () => void;
  onPlanTrip: () => void;
}

const NAV_LINKS: Array<{ id: PublicPage; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'packages', label: 'Tour Packages' },
  { id: 'about', label: 'About Us' },
  { id: 'calculator', label: 'Deal Calculator' },
  { id: 'contact', label: 'Contact & Enquire' },
];

export const WebsiteHeader: React.FC<WebsiteHeaderProps> = ({
  currentPage,
  contactPhone,
  onNavigate,
  onBookNow,
  onOpenEmulator,
  onPlanTrip,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const phoneEntries = parsePhoneEntries(contactPhone);

  useEffect(() => {
    if (!mobileOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (headerRef.current && target && !headerRef.current.contains(target)) {
        setMobileOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [currentPage]);

  const go = (page: PublicPage) => {
    onNavigate(page);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-[var(--st-canvas)]/95 backdrop-blur-md border-b border-amber-900/10 pt-[env(safe-area-inset-top)]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
        {/* Left: Samriddhi Travels Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-2.5 sm:gap-3 text-left min-w-0 shrink focus:outline-none group"
        >
          {mediaAssetLookup.emblem && (
            <img
              src={mediaAssetLookup.emblem}
              alt="Samriddhi Travels"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-amber-700/25 shrink-0"
            />
          )}
          <div className="leading-tight min-w-0">
            <span className="block font-serif-display text-lg sm:text-xl font-bold text-[var(--st-secondary)] tracking-tight group-hover:text-[var(--st-primary)] transition-colors truncate">
              Samriddhi Travels
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-amber-800/80 tracking-wide truncate">
              samriddhitravels.in
            </span>
          </div>
        </button>

        {/* Center: Clean Editorial Navigation */}
        <nav aria-label="Primary website navigation" className="hidden lg:flex items-center gap-4 xl:gap-6">
          {NAV_LINKS.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'text-[var(--st-primary)] font-semibold'
                    : 'text-slate-700 hover:text-[var(--st-secondary)]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[var(--st-primary)] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Side Top: Actions + BOOK NOW! (opens current TMS app) */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="hidden 2xl:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--st-teal-mid)] whitespace-nowrap">
            <Phone className="w-3.5 h-3.5 shrink-0" />
            {phoneEntries.map((entry, idx) => (
              <React.Fragment key={`${entry.telHref}-${idx}`}>
                {idx > 0 && <span aria-hidden="true" className="text-slate-400">/</span>}
                <a
                  href={entry.telHref}
                  className="hover:text-[var(--st-primary)] transition-colors tabular-nums"
                >
                  {entry.display}
                </a>
              </React.Fragment>
            ))}
          </div>

          <PWAInstallButton variant="compact" hideOnMobile />

          {onOpenEmulator && (
            <button
              type="button"
              onClick={onOpenEmulator}
              data-testid="header-emulator-btn"
              title="Test in Android & Apple Phone Emulator"
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 text-[var(--st-teal-mid)] hover:bg-[var(--st-teal-mid)]/5 transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              Emulator
            </button>
          )}

          <button
            type="button"
            onClick={onPlanTrip}
            className="hidden xl:inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 text-[var(--st-teal-mid)] hover:bg-[var(--st-teal-mid)]/5 transition-colors whitespace-nowrap"
          >
            Plan a Trip
          </button>

          <button
            type="button"
            onClick={onBookNow}
            data-testid="header-book-now-btn"
            className="inline-flex items-center px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-bold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white shadow-sm transition-colors whitespace-nowrap tracking-wide uppercase"
          >
            BOOK NOW!
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-site-nav"
            className="lg:hidden p-2 rounded-lg border border-amber-900/15 text-slate-700 hover:bg-amber-50 active:bg-amber-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-site-nav"
          className="lg:hidden absolute left-0 right-0 top-full border-t border-amber-900/10 bg-[var(--st-canvas)]/98 backdrop-blur-md px-4 py-4 space-y-1.5 max-h-[calc(100dvh-5rem)] overflow-y-auto shadow-lg"
        >
          {NAV_LINKS.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  active
                    ? 'bg-amber-100/70 text-[var(--st-primary)] font-semibold'
                    : 'text-slate-700 hover:bg-amber-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-3 mt-2 border-t border-amber-900/10 flex flex-col gap-2">
            <div className="w-full py-2 px-4 text-xs font-semibold text-center text-[var(--st-teal-mid)] flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 tabular-nums">
              <span>Call</span>
              {phoneEntries.map((entry, idx) => (
                <React.Fragment key={`mob-${entry.telHref}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true" className="text-slate-400">/</span>}
                  <a href={entry.telHref} className="hover:text-[var(--st-primary)]">
                    {entry.display}
                  </a>
                </React.Fragment>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onPlanTrip();
              }}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 text-[var(--st-teal-mid)]"
            >
              Plan a Trip
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onBookNow();
              }}
              className="w-full py-2.5 px-4 text-sm font-bold rounded-lg bg-[var(--st-primary)] text-white uppercase tracking-wide"
            >
              BOOK NOW!
            </button>
            <PWAInstallButton
              variant="drawer"
              onActionComplete={() => setMobileOpen(false)}
            />
            {onOpenEmulator && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenEmulator();
                }}
                className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 text-[var(--st-teal-mid)]"
              >
                Test in Phone Emulator
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
