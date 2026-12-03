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
