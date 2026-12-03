import React from 'react';
import { ArrowRight, Award, CarFront, MapPin, ShieldCheck, Users } from 'lucide-react';
import { mediaAssetLookup } from '../../data/tourMedia';
import { FLEET_OPTIONS } from '../../utils/websiteCatalog';
import { MandalaWatermark } from './MandalaWatermark';

interface AboutPageProps {
  onEnquire: (title: string) => void;
  onBookNow: () => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ onEnquire, onBookNow }) => {
  const familyImg = mediaAssetLookup['family-tour'];

  return (
    <div className="bg-[var(--st-canvas)] text-slate-900">
      {/* Header Banner */}
      <section className="relative overflow-hidden bg-[var(--st-secondary)] text-white">
        <MandalaWatermark className="absolute -right-24 -top-20 w-80 h-80 text-amber-200/15 pointer-events-none select-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
            About Samriddhi Travels · Gonda, Uttar Pradesh
          </p>
          <h1 className="font-serif-display text-3xl sm:text-5xl font-bold max-w-3xl leading-tight">
            Rooted in Hospitality, Driven by Local Knowledge
          </h1>
          <p className="text-sm sm:text-base text-teal-100/90 max-w-2xl leading-relaxed">
            Founded in Gonda, Uttar Pradesh, Samriddhi Travels pairs family-oriented domestic
            holiday planning with our own permit-verified fleet operating across UP, Uttarakhand,
            Rajasthan, Himachal Pradesh, Kerala, and Nepal.
          </p>
        </div>
      </section>

      {/* Story Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
            Our Journey
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[var(--st-secondary)]">
            Every Kilometre Planned With Care
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            What started as a dependable family car-hire desk serving Gonda, Ayodhya, and Lucknow
            has grown into a full-service domestic tour and fleet agency trusted by hundreds of
            households every year.
          </p>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Unlike anonymous aggregators, we directly manage our drivers, maintain our vehicles
            in-house with verified insurance, fitness, and state permits, and stay one phone call
            away throughout your yatra or vacation.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-amber-900/10">
            <div>
              <p className="font-serif-display text-2xl sm:text-3xl font-bold text-[var(--st-primary)] tabular-nums">
                500+
              </p>
              <p className="text-xs text-slate-600 mt-0.5">Families Hosted</p>
            </div>
            <div>
              <p className="font-serif-display text-2xl sm:text-3xl font-bold text-[var(--st-secondary)] tabular-nums">
                10+ Yrs
              </p>
              <p className="text-xs text-slate-600 mt-0.5">Route Experience</p>
            </div>
            <div>
              <p className="font-serif-display text-2xl sm:text-3xl font-bold text-[var(--st-secondary)] tabular-nums">
                100+
              </p>
              <p className="text-xs text-slate-600 mt-0.5">India Destinations</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl overflow-hidden shadow-lg border border-amber-900/10 bg-white">
            {familyImg && (
              <img
                src={familyImg}
                alt="Family travelling comfortably across India with Samriddhi Travels"
                referrerPolicy="no-referrer"
                className="w-full aspect-[4/3] object-cover"
              />
            )}
          </div>
        </div>
      </section>

      {/* Fleet Showcase */}
      <section className="bg-[var(--st-sand)] border-y border-amber-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
                In-House Fleet &amp; Safety Standards
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[var(--st-secondary)]">
                Clean, Verified Vehicles for Every Group Size
              </h2>
            </div>
            <button
              type="button"
              onClick={onBookNow}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wide rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white transition-colors shrink-0"
            >
              BOOK NOW! · Check Fleet Availability
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FLEET_OPTIONS.map((fleet) => {
              const photo = mediaAssetLookup[fleet.mediaSlot];
              return (
                <article
                  key={fleet.name}
                  className="bg-white rounded-2xl border border-amber-900/10 overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    {photo && (
                      <img
                        src={photo}
                        alt={fleet.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--st-primary)] inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        {fleet.seats}
                      </p>
                      <h3 className="font-serif-display text-xl font-bold text-[var(--st-secondary)]">
                        {fleet.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {fleet.idealFor}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEnquire(fleet.name)}
                      className="mt-3 text-left text-xs font-semibold text-[var(--st-teal-mid)] hover:text-[var(--st-primary)] inline-flex items-center gap-1"
                    >
                      Request Quote for This Vehicle
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs sm:text-sm text-slate-700">
            <div className="flex items-center gap-2.5 bg-white/80 rounded-xl px-4 py-3 border border-amber-900/10">
              <ShieldCheck className="w-5 h-5 text-[var(--st-teal-mid)] shrink-0" />
              <span>Up-to-date Insurance, Fitness &amp; All-India Tourist Permits</span>
            </div>
            <div className="flex items-center gap-2.5 bg-white/80 rounded-xl px-4 py-3 border border-amber-900/10">
              <CarFront className="w-5 h-5 text-[var(--st-primary)] shrink-0" />
              <span>CNG, Petrol &amp; Diesel options tailored for hill or highway routes</span>
            </div>
            <div className="flex items-center gap-2.5 bg-white/80 rounded-xl px-4 py-3 border border-amber-900/10">
              <Award className="w-5 h-5 text-[var(--st-teal-mid)] shrink-0" />
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--st-primary)]" />
                Direct Gonda, Ayodhya &amp; Lucknow Pickups
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
