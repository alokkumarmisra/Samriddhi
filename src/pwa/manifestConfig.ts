export const SAMRIDDHI_PWA_MANIFEST = {
  id: '/',
  name: 'Samriddhi Travels',
  short_name: 'Samriddhi',
  description:
    'Installable Android & iPhone app for Samriddhi Travels — browse domestic India tour packages, submit enquiries, and manage bookings, routes, and driver trips.',
  theme_color: '#0B3948',
  background_color: '#FFFBF5',
  display: 'standalone' as const,
  orientation: 'portrait-primary' as const,
  start_url: '/',
  scope: '/',
  categories: ['travel', 'navigation', 'business'],
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  shortcuts: [
    {
      name: 'Booking & Fleet App',
      short_name: 'Book App',
      description: 'Open Samriddhi Travels booking register and driver portal',
      url: '/app',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'India Tour Packages',
      short_name: 'Packages',
      description: 'Explore featured family pilgrimages and holiday tours',
      url: '/packages',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Contact & Enquire',
      short_name: 'Enquire',
      description: 'Send a custom trip enquiry or call helpline',
      url: '/contact',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
};
