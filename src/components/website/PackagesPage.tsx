import React, { useState } from 'react';
import { ArrowRight, CalendarDays, Check, MapPin } from 'lucide-react';
import { mediaAssetLookup } from '../../data/tourMedia';
import {
  TOUR_CATEGORIES,
  type TourCategory,
  type TourPackage,
} from '../../utils/websiteCatalog';
import {
  AyodhyaKashiArtwork,
  MandalaWatermark,
  NainitalCorbettArtwork,
} from './MandalaWatermark';

interface PackagesPageProps {
  packages: TourPackage[];
  onEnquirePackage: (packageTitle: string) => void;
}

export const PackagesPage: React.FC<PackagesPageProps> = ({ packages, onEnquirePackage }) => {
  const [selectedCategory, setSelectedCategory] = useState<TourCategory>('All');

  return (
    <div className="bg-[var(--st-canvas)] text-slate-900">
      {/* Deep-Teal Hero Banner */}
      <section className="relative overflow-hidden bg-[var(--st-secondary)] text-white">
        <MandalaWatermark className="absolute -right-24 -top-20 w-80 h-80 text-amber-200/15 pointer-events-none select-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
            Samriddhi Travels · Curated Journeys
          </p>
          <h1 className="font-serif-display text-3xl sm:text-5xl font-bold max-w-3xl leading-tight">
            Domestic India Tour Packages
          </h1>
          <p className="text-sm sm:text-base text-teal-100/90 max-w-2xl leading-relaxed">
            Explore sacred yatras, cool Himalayan valleys, royal Rajasthan circuits, and tranquil
            southern backwaters — every route backed by verified vehicles and family-paced care.
          </p>
        </div>
      </section>

      {/* Filter Tabs + Dynamic Package Cards Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        <div
          role="tablist"
          aria-label="Filter tour packages by category"
          className="flex flex-wrap items-center gap-2 border-b border-amber-900/10 pb-4"
        >
          {TOUR_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                  active
                    ? 'bg-[var(--st-primary)] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-amber-900/15 hover:border-[var(--st-primary)]/40 hover:text-[var(--st-primary)]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Filter shows/hides cards cleanly via CSS hidden class */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {packages.map((pkg) => {
            const isVisible =
              selectedCategory === 'All' || pkg.category === selectedCategory;
            const imgSrc = mediaAssetLookup[pkg.mediaSlot];

            return (
              <article
                key={pkg.id}
                data-category={pkg.category}
                className={`${
                  isVisible ? 'flex' : 'hidden'
                } bg-white rounded-2xl border border-amber-900/10 overflow-hidden shadow-sm hover:shadow-lg transition-shadow flex-col`}
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={pkg.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : pkg.mediaSlot === 'ayodhya-kashi' ? (
                    <AyodhyaKashiArtwork />
                  ) : (
                    <NainitalCorbettArtwork />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
                  />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-semibold text-amber-200">
                    <span>{pkg.category}</span>
                    <span>Best: {pkg.bestSeason}</span>
                  </div>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5 text-[var(--st-primary)]" />
                        {pkg.durationLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[var(--st-teal-mid)]" />
                        {pkg.departureHub}
                      </span>
                    </div>

                    <div>
                      <h2 className="font-serif-display text-2xl font-bold text-[var(--st-secondary)]">
                        {pkg.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                        {pkg.subtitle}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Itinerary Highlights
                      </p>
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {pkg.highlights.map((hl) => (
                          <li key={hl} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--st-primary)] mt-1.5 shrink-0" />
                            <span>{hl}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-amber-900/10">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                        Inclusions
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--st-teal-mid)] font-medium">
                        {pkg.inclusions.map((inc) => (
                          <span key={inc} className="inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            {inc}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-amber-900/10 flex items-center justify-between gap-3">
                    <div>
                      <span className="block text-[11px] text-slate-500">Starting From</span>
                      <span className="text-xl font-bold text-[var(--st-secondary)] tabular-nums">
                        ₹{pkg.priceFromInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] text-slate-500"> / person</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEnquirePackage(pkg.title)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white transition-colors"
                    >
                      Enquire
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
