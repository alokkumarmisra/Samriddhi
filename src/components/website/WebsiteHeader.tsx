import React, { useState } from 'react';
import { Menu, Phone, X } from 'lucide-react';
import { mediaAssetLookup } from '../../data/tourMedia';

export type PublicPage = 'home' | 'packages' | 'about' | 'contact';

interface WebsiteHeaderProps {
  currentPage: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onBookNow: () => void;
  onPlanTrip: () => void;
}

const NAV_LINKS: Array<{ id: PublicPage; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'packages', label: 'Tour Packages' },
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact & Enquire' },
];

export const WebsiteHeader: React.FC<WebsiteHeaderProps> = ({
  currentPage,
  onNavigate,
  onBookNow,
  onPlanTrip,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (page: PublicPage) => {
    onNavigate(page);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FFFBF5]/95 backdrop-blur-md border-b border-amber-900/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
        {/* Left: Samriddhi Travels Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-3 text-left shrink-0 focus:outline-none group"
        >
          {mediaAssetLookup.emblem && (
            <img
              src={mediaAssetLookup.emblem}
              alt="Samriddhi Travels"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-amber-700/25 shrink-0"
            />
          )}
          <div className="leading-tight">
            <span className="block font-serif-display text-lg sm:text-xl font-bold text-[#0B3948] tracking-tight group-hover:text-[#D95D14] transition-colors">
              Samriddhi Travels
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-amber-800/80 tracking-wide">
              samriddhitravels.in
            </span>
          </div>
        </button>

        {/* Center: Clean Editorial Navigation */}
        <nav aria-label="Primary website navigation" className="hidden md:flex items-center gap-7">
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
                    ? 'text-[#D95D14] font-semibold'
                    : 'text-slate-700 hover:text-[#0B3948]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#D95D14] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Side Top: Plan a Trip + BOOK NOW! (opens current TMS app) */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <a
            href="tel:+919839902483"
            className="hidden xl:inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C5C] hover:text-[#D95D14] transition-colors whitespace-nowrap"
          >
            <Phone className="w-3.5 h-3.5" />
            <span className="tabular-nums">+91 98399 02483</span>
          </a>

          <button
            type="button"
            onClick={onPlanTrip}
            className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#0F4C5C]/25 text-[#0F4C5C] hover:bg-[#0F4C5C]/5 transition-colors whitespace-nowrap"
          >
            Plan a Trip
          </button>

          <button
            type="button"
            onClick={onBookNow}
            data-testid="header-book-now-btn"
            className="inline-flex items-center px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-bold rounded-lg bg-[#D95D14] hover:bg-[#B84A0C] text-white shadow-sm transition-colors whitespace-nowrap tracking-wide uppercase"
          >
            BOOK NOW!
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-lg border border-amber-900/15 text-slate-700 hover:bg-amber-50"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-amber-900/10 bg-[#FFFBF5] px-4 py-4 space-y-1.5">
          {NAV_LINKS.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  active
                    ? 'bg-amber-100/70 text-[#D95D14] font-semibold'
                    : 'text-slate-700 hover:bg-amber-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-3 mt-2 border-t border-amber-900/10 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onPlanTrip();
              }}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg border border-[#0F4C5C]/25 text-[#0F4C5C]"
            >
              Plan a Trip
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onBookNow();
              }}
              className="w-full py-2.5 px-4 text-sm font-bold rounded-lg bg-[#D95D14] text-white uppercase tracking-wide"
            >
              BOOK NOW!
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
