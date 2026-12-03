import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  HeartHandshake,
  IndianRupee,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { mediaAssetLookup } from '../../data/tourMedia';
import {
  FAMILY_TESTIMONIALS,
  WHY_CHOOSE_POINTS,
  formatTelHref,
  type WebsiteConfig,
} from '../../utils/websiteCatalog';
import {
  AyodhyaKashiArtwork,
  MandalaWatermark,
  NainitalCorbettArtwork,
} from './MandalaWatermark';
import type { PublicPage } from './WebsiteHeader';

interface HomePageProps {
  websiteConfig: WebsiteConfig;
  onNavigate: (page: PublicPage) => void;
  onEnquirePackage: (packageTitle: string) => void;
}

const TRUST_ICONS = [ShieldCheck, HeartHandshake, IndianRupee, Compass];

export const HomePage: React.FC<HomePageProps> = ({
  websiteConfig,
  onNavigate,
  onEnquirePackage,
}) => {
  const { packages, siteMeta } = websiteConfig;
  const featured = packages.filter((p) => p.featured);
  const featuredPackages = featured.length > 0 ? featured : packages.slice(0, 4);
  const heroPhoto = mediaAssetLookup.hero;
  const familyTourPhoto = mediaAssetLookup['family-tour'];
  const telHref = formatTelHref(siteMeta.contactPhone);

  return (
    <div className="bg-[var(--st-canvas)] text-slate-900">
      {/* 1. HERO: Full-bleed Varanasi Ghats Photography + Dynamic Gradient + Mandala SVG */}
      <section className="relative overflow-hidden bg-[#140B06] text-white">
        {heroPhoto && (
          <img
            src={heroPhoto}
            alt="Evening Ganga Aarti and heritage ghats in Varanasi, India"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-80"
          />
        )}
        <div
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(90deg, rgba(15,10,7,0.92) 0%, rgba(42,20,7,0.75) 55%, color-mix(in srgb, var(--st-primary) 35%, transparent) 100%)',
          }}
          className="absolute inset-0"
        />
        <div
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(0deg, rgba(18,10,5,0.90) 0%, transparent 55%, color-mix(in srgb, var(--st-secondary) 40%, transparent) 100%)',
          }}
          className="absolute inset-0"
        />

        {/* Decorative Mandala Watermark */}
        <MandalaWatermark className="absolute -right-24 -top-16 w-[420px] h-[420px] text-amber-300/20 pointer-events-none select-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] text-amber-300">
              {siteMeta.heroEyebrow}
            </p>

            <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-[58px] font-bold leading-[1.08] tracking-tight text-white">
              {siteMeta.heroTitle}
            </h1>

            <p className="text-base sm:text-lg text-amber-50/90 leading-relaxed max-w-xl">
              {siteMeta.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  onNavigate('packages');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-light)] text-white shadow-lg transition-colors"
              >
                Explore Tour Packages
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onEnquirePackage('Custom Family India Tour')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-lg border border-amber-200/45 bg-white/10 hover:bg-white/20 text-white backdrop-blur-sm transition-colors"
              >
                Plan a Family Trip
              </button>
            </div>

            {/* Unboxed Trust Markers */}
            <div className="pt-6 border-t border-amber-100/20 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm font-medium text-amber-100/90">
              <span>500+ Happy Families</span>
              <span aria-hidden="true" className="text-amber-400">·</span>
              <span>10+ Years Experience</span>
              <span aria-hidden="true" className="text-amber-400">·</span>
              <span>100+ Domestic Destinations</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. FEATURED PACKAGES: Dynamic Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22" data-testid="featured-packages-section">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
              {siteMeta.featuredEyebrow}
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[var(--st-secondary)]">
              {siteMeta.featuredTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              {siteMeta.featuredSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onNavigate('packages');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--st-teal-mid)] hover:text-[var(--st-primary)] transition-colors shrink-0"
          >
            View All {packages.length} Packages
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredPackages.map((pkg, idx) => {
            const imgSrc = mediaAssetLookup[pkg.mediaSlot];
            return (
              <article
                key={pkg.id}
                data-testid={`featured-pkg-${pkg.id}`}
                style={{ animationDelay: `${idx * 75}ms` }}
                className="animate-fade-up group bg-white rounded-2xl border border-amber-900/10 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={pkg.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : pkg.mediaSlot === 'ayodhya-kashi' ? (
                    <AyodhyaKashiArtwork />
                  ) : (
                    <NainitalCorbettArtwork />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent"
                  />
                  <span className="absolute bottom-3 left-3 text-xs font-semibold text-amber-200 tracking-wide uppercase">
                    {pkg.category}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <CalendarDays className="w-3.5 h-3.5 text-[var(--st-primary)]" />
                      <span>{pkg.durationLabel}</span>
                    </div>
                    <h3 className="font-serif-display text-xl font-bold text-[var(--st-secondary)] group-hover:text-[var(--st-primary)] transition-colors">
                      {pkg.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {pkg.subtitle}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-amber-900/10 flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[11px] text-slate-500">Starting From</span>
                      <span className="text-base font-bold text-[var(--st-secondary)] tabular-nums">
                        ₹{pkg.priceFromInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEnquirePackage(pkg.title)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--st-teal-mid)] hover:bg-[var(--st-primary)] text-white transition-colors"
                    >
                      Enquire
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. WHY CHOOSE US: Asymmetric Two-Column Layout + Floating 10+ Years Badge */}
      <section className="bg-[var(--st-sand)] border-y border-amber-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 relative">
            <div className="rounded-2xl overflow-hidden shadow-lg border border-amber-900/10 bg-white">
              {familyTourPhoto && (
                <img
                  src={familyTourPhoto}
                  alt="Indian family enjoying a peaceful monument holiday with Samriddhi Travels"
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[4/3] object-cover"
                />
              )}
            </div>

            <div className="sm:absolute sm:-bottom-6 sm:right-6 mt-4 sm:mt-0 bg-white rounded-xl border border-amber-900/15 shadow-lg px-5 py-4 max-w-xs">
              <p className="font-serif-display text-2xl font-bold text-[var(--st-primary)]">
                10+ Years of Trust
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Verified Gonda &amp; pan-India chauffeur fleet trusted by 500+ families.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6 lg:pl-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
                Why Families Travel With Us
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[var(--st-secondary)]">
                Warmth of a Trusted Local Guide on Every Route
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                We manage our own fleet and inspect every route personally — whether it&apos;s an
                early morning Ganga Aarti in Haridwar or a quiet scenic detour through Himachal.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              {WHY_CHOOSE_POINTS.map((pt, idx) => {
                const Icon = TRUST_ICONS[idx % TRUST_ICONS.length];
                return (
                  <div
                    key={pt.title}
                    className="bg-white/90 rounded-xl p-5 border border-amber-900/10 space-y-2"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[var(--st-teal-mid)]/10 text-[var(--st-teal-mid)] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[var(--st-secondary)]">{pt.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{pt.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. TESTIMONIALS: 3 Warm Family Review Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22">
        <div className="text-center max-w-2xl mx-auto space-y-2 mb-12">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
            Stories From The Road
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[var(--st-secondary)]">
            Cherished Family Memories
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            Real feedback from parents, children, and multi-generation groups who travelled across
            India with Samriddhi Travels.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {FAMILY_TESTIMONIALS.map((review) => (
            <article
              key={review.id}
              className="bg-white rounded-2xl border border-amber-900/10 p-6 shadow-sm flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-amber-500" aria-label={`${review.rating} out of 5 stars`}>
                  {Array.from({ length: review.rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-500" />
                  ))}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  &ldquo;{review.quote}&rdquo;
                </p>
              </div>

              <div className="pt-4 border-t border-amber-900/10 space-y-1">
                <p className="text-sm font-bold text-[var(--st-secondary)]">{review.familyName}</p>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[var(--st-primary)]" />
                    {review.city}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--st-teal-mid)]">{review.destinationTag}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. CTA SECTION: Dynamic Saffron/Accent Banner with Dual Mandala Watermarks */}
      <section
        style={{
          background:
            'linear-gradient(135deg, var(--st-primary-hover) 0%, var(--st-primary) 50%, var(--st-primary-light) 100%)',
        }}
        className="relative overflow-hidden text-white"
      >
        <MandalaWatermark className="absolute -left-24 -bottom-24 w-80 h-80 text-amber-200/20 pointer-events-none select-none" />
        <MandalaWatermark className="absolute -right-20 -top-20 w-80 h-80 text-amber-200/20 pointer-events-none select-none" />

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 text-center space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-100">
            Custom Itineraries &amp; Fixed Family Departures
          </p>
          <h2 className="font-serif-display text-3xl sm:text-5xl font-bold leading-tight">
            {siteMeta.ctaHeadline}
          </h2>
          <p className="text-sm sm:text-base text-amber-50/95 max-w-2xl mx-auto leading-relaxed">
            {siteMeta.ctaSubtitle}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onEnquirePackage('Custom Domestic India Tour')}
              className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-bold rounded-lg bg-[var(--st-sidebar)] hover:bg-[var(--st-secondary)] text-white shadow-lg transition-colors"
            >
              Enquire Now
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={telHref}
              className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-bold rounded-lg bg-white text-[var(--st-primary-hover)] hover:bg-amber-50 shadow-lg transition-colors tabular-nums"
            >
              <Phone className="w-4 h-4" />
              Call {siteMeta.contactPhone}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
