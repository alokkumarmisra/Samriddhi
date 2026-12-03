export type TourCategory = 'All' | 'Pilgrimage' | 'Hill Stations' | 'Heritage' | 'Nature';

export type MediaSlotId =
  | 'hero'
  | 'char-dham'
  | 'royal-rajasthan'
  | 'himalayan-escape'
  | 'kerala-backwaters'
  | 'family-tour'
  | 'ayodhya-kashi'
  | 'nainital-corbett'
  | 'fleet-mpv'
  | 'fleet-sedan'
  | 'fleet-van'
  | 'emblem';

export interface TourPackage {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: Exclude<TourCategory, 'All'>;
  durationLabel: string;
  priceFromInr: number;
  departureHub: string;
  mediaSlot: MediaSlotId;
  featured: boolean;
  bestSeason: string;
  highlights: string[];
  inclusions: string[];
}

export interface WebsiteThemeConfig {
  presetName: string;
  primaryColor: string;
  secondaryColor: string;
  accentTealColor: string;
  sidebarColor: string;
  canvasColor: string;
  sandColor: string;
}

export interface WebsiteSiteMeta {
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  featuredEyebrow: string;
  featuredTitle: string;
  featuredSubtitle: string;
  ctaHeadline: string;
  ctaSubtitle: string;
  contactPhone: string;
  contactEmail: string;
  officeAddress: string;
}

export interface WebsiteConfig {
  theme: WebsiteThemeConfig;
  packages: TourPackage[];
  siteMeta: WebsiteSiteMeta;
  updated_at?: string;
}

export interface EnquiryInput {
  full_name: string;
  mobile: string;
  email: string;
  destination: string;
  travel_date: string;
  travelers: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export const TOUR_CATEGORIES: TourCategory[] = [
  'All',
  'Pilgrimage',
  'Hill Stations',
  'Heritage',
  'Nature',
];

export const MEDIA_SLOT_LABELS: Array<{ id: MediaSlotId; label: string }> = [
  { id: 'char-dham', label: 'Char Dham Himalayan Temple' },
  { id: 'royal-rajasthan', label: 'Royal Rajasthan Heritage Fort' },
  { id: 'himalayan-escape', label: 'Himalayan Pine Mountains' },
  { id: 'kerala-backwaters', label: 'Kerala Backwaters Houseboat' },
  { id: 'ayodhya-kashi', label: 'Ayodhya & Kashi Artwork' },
  { id: 'nainital-corbett', label: 'Nainital & Corbett Artwork' },
  { id: 'hero', label: 'Varanasi Ghats Ganga Aarti' },
  { id: 'family-tour', label: 'Family India Heritage Tour' },
  { id: 'fleet-mpv', label: 'Ertiga / Innova Family MPV' },
  { id: 'fleet-van', label: 'Luxury Tempo Traveller' },
];

export const DEFAULT_WEBSITE_THEME: WebsiteThemeConfig = {
  presetName: 'Saffron & Deep Teal',
  primaryColor: '#D95D14',
  secondaryColor: '#0B3948',
  accentTealColor: '#0F4C5C',
  sidebarColor: '#082F3C',
  canvasColor: '#FFFBF5',
  sandColor: '#F6EFE4',
};

export const WEBSITE_THEME_PRESETS: WebsiteThemeConfig[] = [
  DEFAULT_WEBSITE_THEME,
  {
    presetName: 'Marigold & Royal Indigo',
    primaryColor: '#D97706',
    secondaryColor: '#1E1B4B',
    accentTealColor: '#312E81',
    sidebarColor: '#16133B',
    canvasColor: '#FFFDF7',
    sandColor: '#FEF3C7',
  },
  {
    presetName: 'Kashi Vermilion & Emerald',
    primaryColor: '#C2410C',
    secondaryColor: '#064E3B',
    accentTealColor: '#047857',
    sidebarColor: '#04382A',
    canvasColor: '#FBFDFB',
    sandColor: '#ECFDF5',
  },
  {
    presetName: 'Udaipur Terracotta & Navy',
    primaryColor: '#B45309',
    secondaryColor: '#1E3A5F',
    accentTealColor: '#244C7A',
    sidebarColor: '#13263F',
    canvasColor: '#FCFBF8',
    sandColor: '#F3EFE6',
  },
];

export const DEFAULT_SITE_META: WebsiteSiteMeta = {
  heroEyebrow: 'Samriddhi Travels · samriddhitravels.in',
  heroTitle: 'Discover the Soul of India',
  heroSubtitle:
    "From sacred Char Dham and Kashi pilgrimages to misty Himalayan escapes and Kerala's tranquil backwaters — travel like family with a trusted local guide who knows every turn of the route.",
  featuredEyebrow: 'Signature Family Circuits',
  featuredTitle: 'Featured India Tour Packages',
  featuredSubtitle:
    'Thoughtfully paced itineraries with private chauffeur-driven vehicles, trusted family hotels, and local ground support.',
  ctaHeadline: 'Ready to Plan Your Next Family Yatra or Holiday?',
  ctaSubtitle:
    "Tell us your preferred dates and group size. We'll send a transparent route plan with vehicle options, hotels, and a clear all-inclusive quote within hours.",
  contactPhone: '+91 96827 98249 / +91 97183 83506',
  contactEmail: 'bookings@samriddhitravels.in',
  officeAddress: 'Shivala / Awas Vikas, Gonda, Uttar Pradesh 271001',
};

export const TOUR_PACKAGES: TourPackage[] = [
  {
    id: 'pkg-char-dham',
    slug: 'char-dham-yatra',
    title: 'Char Dham Yatra',
    subtitle: 'Yamunotri, Gangotri, Kedarnath & Badrinath with senior-friendly pacing',
    category: 'Pilgrimage',
    durationLabel: '10 Days / 9 Nights',
    priceFromInr: 28500,
    departureHub: 'Haridwar / Delhi / Gonda',
    mediaSlot: 'char-dham',
    featured: true,
    bestSeason: 'May – Oct',
    highlights: [
      'Private AC/Hill-trained Tempo Traveller or Innova with experienced mountain driver',
      'Clean family hotel stays near temple corridors with pure vegetarian meals',
      'VIP darshan guidance, Haridwar Ganga Aarti & Mana Village visit',
    ],
    inclusions: ['Private Vehicle & Driver', 'Family Hotel Stays', 'Breakfast & Dinner'],
  },
  {
    id: 'pkg-royal-rajasthan',
    slug: 'royal-rajasthan',
    title: 'Royal Rajasthan',
    subtitle: 'Jaipur, Jodhpur, Jaisalmer & Udaipur forts, palaces, and desert camps',
    category: 'Heritage',
    durationLabel: '7 Days / 6 Nights',
    priceFromInr: 22000,
    departureHub: 'Jaipur / Delhi',
    mediaSlot: 'royal-rajasthan',
    featured: true,
    bestSeason: 'Oct – Mar',
    highlights: [
      'Amber Fort, Hawa Mahal & City Palace guided family heritage walks',
      'Sam Sand Dunes sunset camel safari & traditional Rajasthani folk dinner',
      'City of Lakes boat ride at Lake Pichola & Mehrangarh Fort panorama',
    ],
    inclusions: ['Chauffeur-Driven Sedan/SUV', 'Heritage Stays & Camp', 'Sightseeing Transfers'],
  },
  {
    id: 'pkg-himalayan-escape',
    slug: 'himalayan-escape',
    title: 'Himalayan Escape',
    subtitle: 'Shimla, Manali, Solang Valley & Kasol alpine pine retreats',
    category: 'Hill Stations',
    durationLabel: '6 Days / 5 Nights',
    priceFromInr: 18500,
    departureHub: 'Chandigarh / Delhi',
    mediaSlot: 'himalayan-escape',
    featured: true,
    bestSeason: 'Mar – Jun · Dec – Feb',
    highlights: [
      'Atal Tunnel & Sissu valley excursion with snow-point viewpoints',
      'Hadimba Temple, Mall Road strolls & peaceful riverside cafes',
      'Curated child-friendly stops without rushed highway schedules',
    ],
    inclusions: ['Mountain-Spec SUV', 'Scenic Hill Resorts', 'Daily Breakfast & Dinner'],
  },
  {
    id: 'pkg-kerala-backwaters',
    slug: 'kerala-backwaters',
    title: 'Kerala Backwaters',
    subtitle: 'Munnar tea gardens, Thekkady spice hills & Alleppey houseboat cruise',
    category: 'Nature',
    durationLabel: '6 Days / 5 Nights',
    priceFromInr: 24000,
    departureHub: 'Kochi Airport / Ernakulam',
    mediaSlot: 'kerala-backwaters',
    featured: true,
    bestSeason: 'Sep – Apr',
    highlights: [
      'Private full-day Kerala Kettuvallam houseboat stay with freshly cooked meals',
      'Eravikulam tea estates, misty waterfalls & Kathakali cultural evening',
      'Periyar wildlife boat cruise & calm Kovalam/Marari beach relaxation',
    ],
    inclusions: ['AC Family Vehicle', 'Private Houseboat Night', 'Resort Breakfasts'],
  },
  {
    id: 'pkg-ayodhya-kashi',
    slug: 'ayodhya-kashi-prayagraj',
    title: 'Ayodhya, Kashi & Prayagraj',
    subtitle: 'Ram Mandir darshan, Triveni Sangam snan & Kashi Vishwanath corridor',
    category: 'Pilgrimage',
    durationLabel: '4 Days / 3 Nights',
    priceFromInr: 11500,
    departureHub: 'Gonda / Lucknow / Varanasi',
    mediaSlot: 'ayodhya-kashi',
    featured: false,
    bestSeason: 'Year-Round',
    highlights: [
      'Morning Ram Janmabhoomi darshan, Hanuman Garhi & Saryu Ghat evening aarti',
      'Triveni Sangam boat visit in Prayagraj & Vindhyachal Devi darshan',
      'Dashashwamedh Ghat Ganga Aarti & Sarnath guided circuit',
    ],
    inclusions: ['Doorstep Gonda/Lucknow Pickup', 'Driver & Tolls Included', '3-Star Family Hotels'],
  },
  {
    id: 'pkg-nainital-corbett',
    slug: 'nainital-corbett-retreat',
    title: 'Nainital & Jim Corbett',
    subtitle: 'Emerald lakes, Naina Devi blessings, Bhimtal & Corbett jungle safari',
    category: 'Hill Stations',
    durationLabel: '5 Days / 4 Nights',
    priceFromInr: 15500,
    departureHub: 'Lucknow / Gonda / Delhi',
    mediaSlot: 'nainital-corbett',
    featured: false,
    bestSeason: 'Oct – Jun',
    highlights: [
      'Morning Gypsy jungle safari inside Jim Corbett reserve zone',
      'Boating on Naini & Bhimtal lakes with Snow View cable car ride',
      'Kainchi Dham Neem Karoli Baba ashram peaceful morning darshan',
    ],
    inclusions: ['Private Family SUV', 'Jungle Resort & Lake Hotel', 'Meals & Transfers'],
  },
];

export const DEFAULT_WEBSITE_CONFIG: WebsiteConfig = {
  theme: { ...DEFAULT_WEBSITE_THEME },
  packages: TOUR_PACKAGES.map((p) => ({
    ...p,
    highlights: [...p.highlights],
    inclusions: [...p.inclusions],
  })),
  siteMeta: { ...DEFAULT_SITE_META },
};

export const WHY_CHOOSE_POINTS = [
  {
    title: 'Verified Local Drivers & GPS Fleet',
    detail:
      'Every vehicle — from Dzire sedans to Innova Crysta and Tempo Travellers — is agency-owned, permit-compliant, and driven by courteous regional experts.',
  },
  {
    title: 'Thoughtful Family & Senior Pacing',
    detail:
      'No 4 AM rushing or hidden detours. Itineraries leave breathing room for temple darshan, tea breaks, and comfortable evening check-ins.',
  },
  {
    title: '100% Transparent Fare Breakdown',
    detail:
      'Clear GST invoices, upfront toll and state-tax estimates, and zero last-minute surprises from Gonda and Lucknow to any corner of India.',
  },
  {
    title: 'Single-Point Local Trip Support',
    detail:
      'One dedicated phone line from the moment you enquire until your family steps safely back home.',
  },
];

export const FAMILY_TESTIMONIALS = [
  {
    id: 'rev-1',
    familyName: 'Ramesh & Sunita Tiwari',
    city: 'Lucknow, UP',
    destinationTag: 'Char Dham Yatra · 10 Days',
    quote:
      'Took our parents in their 70s for Char Dham with Samriddhi Travels. Our driver knew every clean dhaba and rested safely before mountain dusk. Truly felt like travelling with family.',
    rating: 5,
  },
  {
    id: 'rev-2',
    familyName: 'Ananya & Vivek Shukla',
    city: 'Gonda, UP',
    destinationTag: 'Royal Rajasthan · 7 Days',
    quote:
      'Everything from Jaipur fort timings to the Jaisalmer desert tent was arranged cleanly. Transparent billing and a spotless Innova Crysta throughout the week.',
    rating: 5,
  },
  {
    id: 'rev-3',
    familyName: 'Dr. Praveen Mishra Family',
    city: 'Ayodhya, UP',
    destinationTag: 'Kerala Backwaters · 6 Days',
    quote:
      'Our kids loved the Alleppey houseboat and Munnar tea hills. Alok ji checked in personally on day three to make sure everyone was comfortable.',
    rating: 5,
  },
];

export const FLEET_OPTIONS = [
  {
    name: 'Executive Sedan (Dzire / Aura)',
    seats: '4 Passengers + Luggage',
    idealFor: 'Couples & small family temple circuits across Ayodhya, Kashi & Lucknow',
    mediaSlot: 'fleet-sedan' as MediaSlotId,
  },
  {
    name: 'Family MPV (Ertiga / Innova Crysta)',
    seats: '6–7 Passengers + Roof Carrier',
    idealFor: 'Multi-generation hill station trips, Char Dham & Rajasthan family tours',
    mediaSlot: 'fleet-mpv' as MediaSlotId,
  },
  {
    name: 'Luxury Tempo Traveller / Urbania',
    seats: '12–17 Pushback Recliner Seats',
    idealFor: 'Joint family yatras, wedding group transfers & corporate retreats',
    mediaSlot: 'fleet-van' as MediaSlotId,
  },
];

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function parseHexRgb(hex: string): [number, number, number] {
  const safe = sanitizeHexColor(hex, '#D95D14');
  return [
    parseInt(safe.slice(1, 3), 16),
    parseInt(safe.slice(3, 5), 16),
    parseInt(safe.slice(5, 7), 16),
  ];
}

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

export function darkenHex(hex: string, ratio = 0.16): string {
  const [r, g, b] = parseHexRgb(hex);
  const f = Math.max(0, Math.min(1, 1 - ratio));
  return `#${toHex(r * f)}${toHex(g * f)}${toHex(b * f)}`;
}

export function lightenHex(hex: string, ratio = 0.14): string {
  const [r, g, b] = parseHexRgb(hex);
  const f = Math.max(0, Math.min(1, ratio));
  return `#${toHex(r + (255 - r) * f)}${toHex(g + (255 - g) * f)}${toHex(b + (255 - b) * f)}`;
}

export function formatTelHref(phone: string): string {
  const primary = (phone || '').split(/[/,|;]/)[0] || '';
  const digits = primary.replace(/\D/g, '');
  if (!digits) return 'tel:+919682798249';
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:+${digits}`;
}

export interface PhoneEntry {
  display: string;
  telHref: string;
}

export function parsePhoneEntries(phone: string): PhoneEntry[] {
  const parts = (phone || '')
    .split(/[/,|;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return [{ display: '+91 96827 98249', telHref: 'tel:+919682798249' }];
  }
  return parts.map((display) => ({
    display,
    telHref: formatTelHref(display),
  }));
}

const VALID_CATEGORIES: Array<Exclude<TourCategory, 'All'>> = [
  'Pilgrimage',
  'Hill Stations',
  'Heritage',
  'Nature',
];

const VALID_MEDIA_SLOTS: MediaSlotId[] = [
  'hero',
  'char-dham',
  'royal-rajasthan',
  'himalayan-escape',
  'kerala-backwaters',
  'family-tour',
  'ayodhya-kashi',
  'nainital-corbett',
  'fleet-mpv',
  'fleet-sedan',
  'fleet-van',
  'emblem',
];

export function sanitizeWebsiteConfig(raw: unknown): WebsiteConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawTheme = (input.theme && typeof input.theme === 'object'
    ? input.theme
    : {}) as Record<string, unknown>;
  const rawMeta = (input.siteMeta && typeof input.siteMeta === 'object'
    ? input.siteMeta
    : {}) as Record<string, unknown>;

  const theme: WebsiteThemeConfig = {
    presetName: String(rawTheme.presetName || DEFAULT_WEBSITE_THEME.presetName).trim().slice(0, 60) || DEFAULT_WEBSITE_THEME.presetName,
    primaryColor: sanitizeHexColor(rawTheme.primaryColor, DEFAULT_WEBSITE_THEME.primaryColor),
    secondaryColor: sanitizeHexColor(rawTheme.secondaryColor, DEFAULT_WEBSITE_THEME.secondaryColor),
    accentTealColor: sanitizeHexColor(rawTheme.accentTealColor, DEFAULT_WEBSITE_THEME.accentTealColor),
    sidebarColor: sanitizeHexColor(rawTheme.sidebarColor, DEFAULT_WEBSITE_THEME.sidebarColor),
    canvasColor: sanitizeHexColor(rawTheme.canvasColor, DEFAULT_WEBSITE_THEME.canvasColor),
    sandColor: sanitizeHexColor(rawTheme.sandColor, DEFAULT_WEBSITE_THEME.sandColor),
  };

  const str = (val: unknown, fallback: string, maxLen = 400): string => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };

  const siteMeta: WebsiteSiteMeta = {
    heroEyebrow: str(rawMeta.heroEyebrow, DEFAULT_SITE_META.heroEyebrow, 120),
    heroTitle: str(rawMeta.heroTitle, DEFAULT_SITE_META.heroTitle, 140),
    heroSubtitle: str(rawMeta.heroSubtitle, DEFAULT_SITE_META.heroSubtitle, 420),
    featuredEyebrow: str(rawMeta.featuredEyebrow, DEFAULT_SITE_META.featuredEyebrow, 100),
    featuredTitle: str(rawMeta.featuredTitle, DEFAULT_SITE_META.featuredTitle, 140),
    featuredSubtitle: str(rawMeta.featuredSubtitle, DEFAULT_SITE_META.featuredSubtitle, 320),
    ctaHeadline: str(rawMeta.ctaHeadline, DEFAULT_SITE_META.ctaHeadline, 160),
    ctaSubtitle: str(rawMeta.ctaSubtitle, DEFAULT_SITE_META.ctaSubtitle, 380),
    contactPhone: str(rawMeta.contactPhone, DEFAULT_SITE_META.contactPhone, 80),
    contactEmail: str(rawMeta.contactEmail, DEFAULT_SITE_META.contactEmail, 120),
    officeAddress: str(rawMeta.officeAddress, DEFAULT_SITE_META.officeAddress, 220),
  };

  const rawPackages = Array.isArray(input.packages) ? input.packages : DEFAULT_WEBSITE_CONFIG.packages;
  const packages: TourPackage[] = rawPackages
    .slice(0, 30)
    .map((item, idx): TourPackage | null => {
      if (!item || typeof item !== 'object') return null;
      const p = item as Record<string, unknown>;
      const title = typeof p.title === 'string' ? p.title.trim().slice(0, 120) : '';
      if (!title) return null;
      const category = VALID_CATEGORIES.includes(p.category as Exclude<TourCategory, 'All'>)
        ? (p.category as Exclude<TourCategory, 'All'>)
        : 'Pilgrimage';
      const mediaSlot = VALID_MEDIA_SLOTS.includes(p.mediaSlot as MediaSlotId)
        ? (p.mediaSlot as MediaSlotId)
        : 'char-dham';
      const rawPrice = Number(p.priceFromInr);
      const priceFromInr = Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice) : 15000;
      const slugBase = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const highlights = Array.isArray(p.highlights)
        ? p.highlights.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 8)
        : [];
      const inclusions = Array.isArray(p.inclusions)
        ? p.inclusions.map((i) => String(i || '').trim()).filter(Boolean).slice(0, 8)
        : [];

      return {
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 64) : `pkg-${slugBase || idx + 1}`,
        slug: typeof p.slug === 'string' && p.slug.trim() ? p.slug.trim().slice(0, 80) : slugBase || `package-${idx + 1}`,
        title,
        subtitle: typeof p.subtitle === 'string' ? p.subtitle.trim().slice(0, 260) : '',
        category,
        durationLabel:
          typeof p.durationLabel === 'string' && p.durationLabel.trim()
            ? p.durationLabel.trim().slice(0, 60)
            : '4 Days / 3 Nights',
        priceFromInr,
        departureHub:
          typeof p.departureHub === 'string' && p.departureHub.trim()
            ? p.departureHub.trim().slice(0, 90)
            : 'Gonda / Lucknow',
        mediaSlot,
        featured: Boolean(p.featured),
        bestSeason:
          typeof p.bestSeason === 'string' && p.bestSeason.trim()
            ? p.bestSeason.trim().slice(0, 60)
            : 'Year-Round',
        highlights: highlights.length > 0 ? highlights : ['Private chauffeur-driven family vehicle'],
        inclusions: inclusions.length > 0 ? inclusions : ['Private Vehicle & Driver'],
      };
    })
    .filter((p): p is TourPackage => p !== null);

  return {
    theme,
    packages: packages.length > 0 ? packages : DEFAULT_WEBSITE_CONFIG.packages,
    siteMeta,
    updated_at: typeof input.updated_at === 'string' ? input.updated_at : undefined,
  };
}

export function filterTourPackages(
  packages: TourPackage[],
  category: TourCategory
): TourPackage[] {
  if (category === 'All') return packages;
  return packages.filter((pkg) => pkg.category === category);
}

export function validateEnquiryInput(input: EnquiryInput): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.full_name.trim();
  const mobileDigits = input.mobile.replace(/\D/g, '');
  const email = input.email.trim();
  const destination = input.destination.trim();

  if (name.length < 2) {
    errors.full_name = 'Please enter your full name (at least 2 characters).';
  }
  if (mobileDigits.length < 10) {
    errors.mobile = 'Please enter a valid 10-digit mobile or WhatsApp number.';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid email address or leave it blank.';
  }
  if (destination.length < 2) {
    errors.destination = 'Please choose a tour package or enter your destination.';
  }
  if (!Number.isFinite(input.travelers) || input.travelers < 1 || input.travelers > 50) {
    errors.travelers = 'Travelers count must be between 1 and 50.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
