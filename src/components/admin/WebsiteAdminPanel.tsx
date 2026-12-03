import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { mediaAssetLookup } from '../../data/tourMedia';
import {
  AyodhyaKashiArtwork,
  NainitalCorbettArtwork,
} from '../website/MandalaWatermark';
import { tmsApi } from '../../utils/apiClient';
import {
  DEFAULT_WEBSITE_CONFIG,
  MEDIA_SLOT_LABELS,
  TOUR_CATEGORIES,
  WEBSITE_THEME_PRESETS,
  sanitizeWebsiteConfig,
  type MediaSlotId,
  type TourCategory,
  type TourPackage,
  type WebsiteConfig,
  type WebsiteThemeConfig,
} from '../../utils/websiteCatalog';
import { applyWebsiteThemeToDocument } from '../../utils/themeDom';

interface WebsiteAdminPanelProps {
  config: WebsiteConfig;
  onConfigSaved: (next: WebsiteConfig) => void;
  onRefreshWorkspace?: () => Promise<void>;
  onOpenPublicWebsite?: () => void;
}

const COLOR_FIELDS: Array<{
  key: keyof Omit<WebsiteThemeConfig, 'presetName'>;
  label: string;
  hint: string;
}> = [
  {
    key: 'primaryColor',
    label: 'Primary Brand & CTA Color',
    hint: 'Used on BOOK NOW!, Enquire buttons, active tabs & highlights',
  },
  {
    key: 'secondaryColor',
    label: 'Secondary Headings & Banners',
    hint: 'Hero banners, section titles, cards & sign-in header',
  },
  {
    key: 'accentTealColor',
    label: 'Accent Links & Package Actions',
    hint: 'Secondary buttons, links & icon accents',
  },
  {
    key: 'sidebarColor',
    label: 'Sidebar & Footer Deep Color',
    hint: 'App navigation sidebar & website footer background',
  },
  {
    key: 'canvasColor',
    label: 'Page Background Canvas',
    hint: 'Main background surface across website & booking app',
  },
  {
    key: 'sandColor',
    label: 'Section Band & Card Tint',
    hint: 'Warm alternating section bands & feature cards',
  },
];

export const WebsiteAdminPanel: React.FC<WebsiteAdminPanelProps> = ({
  config,
  onConfigSaved,
  onRefreshWorkspace,
  onOpenPublicWebsite,
}) => {
  const [draft, setDraft] = useState<WebsiteConfig>(() => sanitizeWebsiteConfig(config));
  const [expandedPkgId, setExpandedPkgId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(sanitizeWebsiteConfig(config));
  }, [config]);

  // Live preview draft theme while editing inside Admin Panel; restore saved theme on unmount if not saved
  useEffect(() => {
    applyWebsiteThemeToDocument(draft.theme);
  }, [draft.theme]);

  useEffect(() => {
    return () => {
      applyWebsiteThemeToDocument(config.theme);
    };
  }, [config]);

  const featuredCount = draft.packages.filter((p) => p.featured).length;

  const handleSelectPreset = (preset: WebsiteThemeConfig) => {
    setDraft((prev) => ({
      ...prev,
      theme: { ...preset },
    }));
    setNotice('');
  };

  const handleColorChange = (
    key: keyof Omit<WebsiteThemeConfig, 'presetName'>,
    value: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      theme: {
        ...prev.theme,
        presetName: 'Custom Palette',
        [key]: value,
      },
    }));
  };

  const updatePackage = (id: string, patch: Partial<TourPackage>) => {
    setDraft((prev) => ({
      ...prev,
      packages: prev.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const movePackage = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.packages.length) return prev;
      const copy = [...prev.packages];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return { ...prev, packages: copy };
    });
  };

  const handleAddPackage = () => {
    const newId = `pkg-custom-${Date.now().toString(36)}`;
    const newPkg: TourPackage = {
      id: newId,
      slug: `custom-tour-${Date.now().toString(36)}`,
      title: 'New India Family Tour',
      subtitle: 'Custom private vehicle tour package with family-friendly hotel stays',
      category: 'Pilgrimage',
      durationLabel: '5 Days / 4 Nights',
      priceFromInr: 14500,
      departureHub: 'Gonda / Lucknow / Delhi',
      mediaSlot: 'char-dham',
      featured: true,
      bestSeason: 'Year-Round',
      highlights: [
        'Private AC family vehicle with verified local driver',
        'Clean family accommodation with flexible darshan & sightseeing timings',
      ],
      inclusions: ['Private Vehicle & Driver', 'Tolls & Parking', 'Family Hotel Stays'],
    };
    setDraft((prev) => ({
      ...prev,
      packages: [...prev.packages, newPkg],
    }));
    setExpandedPkgId(newId);
    setNotice('Added new tour package at bottom of list. Customize details and click Save & Publish.');
  };

  const handleDeletePackage = (id: string) => {
    if (draft.packages.length <= 1) {
      setError('At least one tour package must remain in the catalog.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      packages: prev.packages.filter((p) => p.id !== id),
    }));
    if (expandedPkgId === id) {
      setExpandedPkgId(null);
    }
  };

  const handleResetDefaults = () => {
    const defaults = sanitizeWebsiteConfig(DEFAULT_WEBSITE_CONFIG);
    setDraft(defaults);
    setNotice('Restored default Saffron & Deep Teal theme, packages, and +91 96827 98249 / +91 97183 83506. Click Save & Publish to persist.');
    setError('');
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const clean = sanitizeWebsiteConfig(draft);
      const res = await tmsApi.updateWebsiteConfig(clean);
      onConfigSaved(res.config);
      applyWebsiteThemeToDocument(res.config.theme);
      if (onRefreshWorkspace) {
        await onRefreshWorkspace();
      }
      setNotice('Website theme, Featured India Tour Packages, pricing, and mobile number saved and published live!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish website settings.');
    } finally {
      setSaving(false);
    }
  };

  const categoryOptions = TOUR_CATEGORIES.filter(
    (c): c is Exclude<TourCategory, 'All'> => c !== 'All'
  );

  return (
    <div className="space-y-6" data-testid="website-admin-panel">
      {/* Sticky Header & Publish Bar */}
      <div className="bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--st-primary)]">
            <Palette className="w-4 h-4" />
            <span>Website &amp; Theme Admin Panel</span>
          </div>
          <h2 className="font-serif-display text-xl sm:text-2xl font-bold text-[var(--st-secondary)] dark:text-white">
            Customize Packages, Pricing, Colors &amp; Contact Number
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Changes update <span className="font-semibold">samriddhitravels.in</span> (Featured India Tour Packages, Tour Catalog, Hero &amp; Contact) and the unified Booking App palette.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenPublicWebsite && (
            <button
              type="button"
              onClick={onOpenPublicWebsite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/30 text-[var(--st-teal-mid)] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Live Website
            </button>
          )}
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            data-testid="publish-website-config-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white shadow-sm disabled:opacity-50 transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Publishing...' : 'Save & Publish Changes'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          data-testid="website-admin-notice"
          className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* SECTION 1: THEME & BRAND COLORS */}
      <section className="bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-900/10 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-serif-display text-lg font-bold text-[var(--st-secondary)] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--st-primary)]" />
              Theme &amp; Brand Color Studio
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Pick a curated festive Indian palette or customize any color directly. Live preview applies immediately.
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-md bg-[var(--st-sand)] dark:bg-slate-800 text-[var(--st-secondary)] dark:text-amber-300">
            Active: {draft.theme.presetName}
          </span>
        </div>

        {/* 1-Click Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {WEBSITE_THEME_PRESETS.map((preset) => {
            const isSelected =
              draft.theme.primaryColor === preset.primaryColor &&
              draft.theme.secondaryColor === preset.secondaryColor &&
              draft.theme.sidebarColor === preset.sidebarColor;
            return (
              <button
                key={preset.presetName}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  isSelected
                    ? 'border-[var(--st-primary)] ring-2 ring-[var(--st-primary)]/20 bg-[var(--st-sand)]/50 dark:bg-slate-800'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {preset.presetName}
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-[var(--st-primary)] shrink-0" />}
                </div>
                <div className="flex items-center gap-1.5">
                  {[
                    preset.primaryColor,
                    preset.secondaryColor,
                    preset.accentTealColor,
                    preset.sidebarColor,
                    preset.canvasColor,
                    preset.sandColor,
                  ].map((hex, i) => (
                    <span
                      key={i}
                      style={{ backgroundColor: hex }}
                      className="w-6 h-6 rounded-md border border-black/15 shadow-xs"
                      title={hex}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Fine-Grained Color Pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          {COLOR_FIELDS.map((field) => {
            const value = draft.theme[field.key];
            return (
              <div
                key={field.key}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-start gap-3"
              >
                <input
                  type="color"
                  aria-label={field.label}
                  data-testid={`color-picker-${field.key}`}
                  value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#D95D14'}
                  onChange={(e) => handleColorChange(field.key, e.target.value.toUpperCase())}
                  className="w-11 h-11 rounded-lg border border-slate-300 cursor-pointer shrink-0 bg-transparent p-0.5"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <label
                    htmlFor={`hex-${field.key}`}
                    className="block text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {field.label}
                  </label>
                  <input
                    id={`hex-${field.key}`}
                    type="text"
                    value={value}
                    onChange={(e) => handleColorChange(field.key, e.target.value.toUpperCase())}
                    maxLength={7}
                    className="w-28 px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {field.hint}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: CONTACT NUMBER & HERO COPY */}
      <section className="bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="border-b border-amber-900/10 dark:border-slate-800 pb-3">
          <h3 className="font-serif-display text-lg font-bold text-[var(--st-secondary)] dark:text-white flex items-center gap-2">
            <Phone className="w-4 h-4 text-[var(--st-primary)]" />
            Public Contact Details &amp; Website Headings
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Updates header phone link, footer desk, contact page, enquiry modal, and homepage copy.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label htmlFor="admin-phone" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Primary Mobile / WhatsApp Number
            </label>
            <input
              id="admin-phone"
              type="text"
              value={draft.siteMeta.contactPhone}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  siteMeta: { ...prev.siteMeta, contactPhone: e.target.value },
                }))
              }
              className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="admin-email" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Booking Email
            </label>
            <input
              id="admin-email"
              type="email"
              value={draft.siteMeta.contactEmail}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  siteMeta: { ...prev.siteMeta, contactEmail: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="admin-address" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Office Address
            </label>
            <input
              id="admin-address"
              type="text"
              value={draft.siteMeta.officeAddress}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  siteMeta: { ...prev.siteMeta, officeAddress: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="admin-hero-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Hero Headline
            </label>
            <input
              id="admin-hero-title"
              type="text"
              value={draft.siteMeta.heroTitle}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  siteMeta: { ...prev.siteMeta, heroTitle: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="admin-featured-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Featured Section Heading
            </label>
            <input
              id="admin-featured-title"
              type="text"
              value={draft.siteMeta.featuredTitle}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  siteMeta: { ...prev.siteMeta, featuredTitle: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="admin-cta-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Bottom CTA Headline
            </label>
            <input
              id="admin-cta-title"
              type="text"
              value={draft.siteMeta.ctaHeadline}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  siteMeta: { ...prev.siteMeta, ctaHeadline: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </section>

      {/* SECTION 3: FEATURED INDIA TOUR PACKAGES & LISTING PRICES */}
      <section className="bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-900/10 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-serif-display text-lg font-bold text-[var(--st-secondary)] dark:text-white flex items-center gap-2">
              <Star className="w-4 h-4 text-[var(--st-primary)] fill-[var(--st-primary)]" />
              Featured India Tour Packages &amp; Listing Prices
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Toggle which packages appear in &ldquo;Featured India Tour Packages&rdquo; on the homepage, reorder cards, or update Starting From (₹) prices directly.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--st-sand)] dark:bg-slate-800 text-[var(--st-secondary)] dark:text-amber-300 tabular-nums">
              {featuredCount} Featured · {draft.packages.length} Total
            </span>
            <button
              type="button"
              onClick={handleAddPackage}
              data-testid="add-tour-package-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[var(--st-secondary)] hover:bg-[var(--st-teal-mid)] text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Package
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {draft.packages.map((pkg, idx) => {
            const expanded = expandedPkgId === pkg.id;
            const thumb = mediaAssetLookup[pkg.mediaSlot];
            return (
              <div
                key={pkg.id}
                data-testid={`admin-pkg-row-${pkg.id}`}
                className={`rounded-xl border transition-colors ${
                  pkg.featured
                    ? 'border-[var(--st-primary)]/40 bg-[var(--st-canvas)] dark:bg-slate-950'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  {/* Left: Thumbnail + Featured Toggle + Title & Summary */}
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={pkg.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-12 rounded-lg object-cover border border-amber-900/15 shrink-0"
                      />
                    ) : pkg.mediaSlot === 'ayodhya-kashi' ? (
                      <div className="w-16 h-12 rounded-lg overflow-hidden border border-amber-900/15 shrink-0">
                        <AyodhyaKashiArtwork />
                      </div>
                    ) : pkg.mediaSlot === 'nainital-corbett' ? (
                      <div className="w-16 h-12 rounded-lg overflow-hidden border border-amber-900/15 shrink-0">
                        <NainitalCorbettArtwork />
                      </div>
                    ) : (
                      <div className="w-16 h-12 rounded-lg bg-[var(--st-secondary)] text-amber-200 flex items-center justify-center shrink-0">
                        <Compass className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-serif-display text-base font-bold text-[var(--st-secondary)] dark:text-white truncate">
                          {pkg.title}
                        </h4>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {pkg.category} · {pkg.durationLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {pkg.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Right: Featured Checkbox + Direct Price Input + Reorder + Edit/Delete */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer px-2.5 py-1.5 rounded-lg border border-amber-900/15 dark:border-slate-700 bg-white dark:bg-slate-900">
                      <input
                        type="checkbox"
                        checked={pkg.featured}
                        data-testid={`pkg-featured-toggle-${pkg.id}`}
                        onChange={(e) => updatePackage(pkg.id, { featured: e.target.checked })}
                        className="w-3.5 h-3.5 accent-[var(--st-primary)]"
                      />
                      <span className={pkg.featured ? 'text-[var(--st-primary)]' : 'text-slate-500'}>
                        Featured
                      </span>
                    </label>

                    <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1">
                      <span className="text-xs font-semibold text-slate-500">₹</span>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        aria-label={`Price for ${pkg.title}`}
                        data-testid={`pkg-price-input-${pkg.id}`}
                        value={pkg.priceFromInr}
                        onChange={(e) =>
                          updatePackage(pkg.id, {
                            priceFromInr: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-24 text-xs font-bold font-mono tabular-nums text-[var(--st-secondary)] dark:text-white bg-transparent focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePackage(idx, -1)}
                        title="Move up"
                        aria-label={`Move ${pkg.title} up`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.packages.length - 1}
                        onClick={() => movePackage(idx, 1)}
                        title="Move down"
                        aria-label={`Move ${pkg.title} down`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedPkgId(expanded ? null : pkg.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span>{expanded ? 'Done' : 'Edit Details'}</span>
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePackage(pkg.id)}
                      title="Remove package"
                      aria-label={`Remove ${pkg.title}`}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Package Detail Form */}
                {expanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-amber-900/10 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">Package Title *</label>
                      <input
                        type="text"
                        value={pkg.title}
                        onChange={(e) => updatePackage(pkg.id, { title: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Category</label>
                      <select
                        value={pkg.category}
                        onChange={(e) =>
                          updatePackage(pkg.id, {
                            category: e.target.value as Exclude<TourCategory, 'All'>,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Duration Label</label>
                      <input
                        type="text"
                        value={pkg.durationLabel}
                        onChange={(e) => updatePackage(pkg.id, { durationLabel: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Departure Hub</label>
                      <input
                        type="text"
                        value={pkg.departureHub}
                        onChange={(e) => updatePackage(pkg.id, { departureHub: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Best Season</label>
                      <input
                        type="text"
                        value={pkg.bestSeason}
                        onChange={(e) => updatePackage(pkg.id, { bestSeason: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Cover Photo / Artwork</label>
                      <select
                        value={pkg.mediaSlot}
                        onChange={(e) =>
                          updatePackage(pkg.id, { mediaSlot: e.target.value as MediaSlotId })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        {MEDIA_SLOT_LABELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block font-semibold mb-1">Subtitle / Short Summary</label>
                      <input
                        type="text"
                        value={pkg.subtitle}
                        onChange={(e) => updatePackage(pkg.id, { subtitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1">
                        Itinerary Highlights (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={pkg.highlights.join('\n')}
                        onChange={(e) =>
                          updatePackage(pkg.id, {
                            highlights: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        Inclusions (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={pkg.inclusions.join('\n')}
                        onChange={(e) =>
                          updatePackage(pkg.id, {
                            inclusions: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
