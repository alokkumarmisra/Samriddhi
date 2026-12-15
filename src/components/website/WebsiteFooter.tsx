import React from 'react';
import { Globe, Mail, MapPin, Phone } from 'lucide-react';
import { parsePhoneEntries, type WebsiteConfig } from '../../utils/websiteCatalog';
import type { PublicPage } from './WebsiteHeader';

interface WebsiteFooterProps {
  websiteConfig: WebsiteConfig;
  onNavigate: (page: PublicPage) => void;
  onBookNow: () => void;
  onSelectDestination: (title: string) => void;
}

export const WebsiteFooter: React.FC<WebsiteFooterProps> = ({
  websiteConfig,
  onNavigate,
  onBookNow,
  onSelectDestination,
}) => {
  const { siteMeta, packages } = websiteConfig;
  const popularDestinations = packages.slice(0, 5).map((p) => p.title);
  const phoneEntries = parsePhoneEntries(siteMeta.contactPhone);

  const go = (page: PublicPage) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-[var(--st-sidebar)] text-slate-200 border-t border-teal-900/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
        {/* Column 1: Brand Voice */}
        <div className="lg:col-span-4 space-y-4">
          <div>
            <h2 className="font-serif-display text-2xl font-bold text-white">
              Samriddhi Travels
            </h2>
            <p className="text-xs text-amber-300 mt-1 font-medium">
              Trusted Local Guide Across India · Since 2015
            </p>
          </div>
          <p className="text-sm text-teal-100/85 leading-relaxed max-w-sm">
            Crafting warm, safe, and thoughtfully paced domestic India family holidays, sacred
            pilgrimages, and chauffeur-driven fleet journeys from Gonda &amp; Lucknow to every major
            corridor across India.
          </p>
          <button
            type="button"
            onClick={onBookNow}
            className="inline-flex items-center px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-light)] text-white transition-colors"
          >
            BOOK NOW! · Open Fleet App
          </button>
        </div>

        {/* Column 2: Quick Links */}
        <div className="lg:col-span-2 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Quick Links
          </h3>
          <ul className="space-y-2 text-sm text-teal-100/90">
            <li>
              <button type="button" onClick={() => go('home')} className="hover:text-white transition-colors">
                Home
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('packages')} className="hover:text-white transition-colors">
                Tour Packages
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('about')} className="hover:text-white transition-colors">
                About Us &amp; Fleet
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('contact')} className="hover:text-white transition-colors">
                Contact &amp; Enquire
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('calculator')} className="hover:text-white transition-colors">
                Profit Calculator
              </button>
            </li>
            <li>
              <button type="button" onClick={onBookNow} className="font-semibold text-amber-300 hover:text-amber-200 transition-colors">
                BOOK NOW!
              </button>
            </li>
          </ul>
        </div>

        {/* Column 3: Popular Destinations */}
        <div className="lg:col-span-3 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Popular Destinations
          </h3>
          <ul className="space-y-2 text-sm text-teal-100/90">
            {popularDestinations.map((dest) => (
              <li key={dest}>
                <button
                  type="button"
                  onClick={() => onSelectDestination(dest)}
                  className="hover:text-white transition-colors text-left"
                >
                  {dest}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Column 4: Contact Desk */}
        <div className="lg:col-span-3 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Travel Desk &amp; Dispatch
          </h3>
          <ul className="space-y-2.5 text-sm text-teal-100/90">
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{siteMeta.officeAddress}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                {phoneEntries.map((entry, idx) => (
                  <React.Fragment key={`${entry.telHref}-${idx}`}>
                    {idx > 0 && <span aria-hidden="true" className="text-teal-300/60">/</span>}
                    <a href={entry.telHref} className="hover:text-white transition-colors">
                      {entry.display}
                    </a>
                  </React.Fragment>
                ))}
              </div>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-amber-400 shrink-0" />
              <a href={`mailto:${siteMeta.contactEmail}`} className="hover:text-white break-all">
                {siteMeta.contactEmail}
              </a>
            </li>
            <li className="flex items-center gap-2.5">
              <Globe className="w-4 h-4 text-amber-400 shrink-0" />
              <span>samriddhitravels.in</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-teal-800/70 bg-[var(--st-sidebar-deep)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-teal-200/75">
          <p>© {new Date().getFullYear()} Samriddhi Travels · samriddhitravels.in · All rights reserved.</p>
          <p>Domestic India Pilgrimages, Family Holidays &amp; Verified Chauffeur Fleet</p>
        </div>
      </div>
    </footer>
  );
};
