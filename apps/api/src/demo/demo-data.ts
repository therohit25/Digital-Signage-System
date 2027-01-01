import type { MediaContentType, OrganizationRole } from '@signage/shared-types';

/** A made-up jewellery brand. Everything refers to everything else by name. */
export const DEMO = {
  organization: 'Aurevia Jewels',

  locations: [
    { name: 'Pune Flagship Store', address: 'Shop 1, Demo Arcade, FC Road, Pune 411004' },
    { name: 'Mumbai Bandra Boutique', address: 'Shop 12, Sample Plaza, Linking Road, Mumbai 400050' },
    { name: 'Bengaluru Studio', address: 'Unit 5, Example House, MG Road, Bengaluru 560001' },
  ].map((location) => ({ ...location, timezone: 'Asia/Kolkata' })),

  media: [
    ...[
      '01-welcome',
      '02-solitaire-diamond-rings',
      '03-heritage-gold',
      '04-bridal-collection',
      '05-sterling-silver',
      '06-diamond-bracelets',
      '07-gold-bangles',
      '08-diamond-earrings',
      '09-festive-offer',
      '10-coloured-gemstones',
      '11-everyday-gold',
      '12-store-services',
    ].map((name) => ({ name, file: `images/${name}.jpg`, contentType: 'image/jpeg' as MediaContentType })),
    ...['brand-film', 'diamond-film', 'gold-film', 'bridal-film'].map((name) => ({
      name,
      file: `videos/${name}.mp4`,
      contentType: 'video/mp4' as MediaContentType,
    })),
  ],

  /** Media name, and seconds for images. Videos play to their end. */
  playlists: [
    {
      name: 'Everyday Showcase',
      items: [
        ['01-welcome', 8],
        ['brand-film'],
        ['02-solitaire-diamond-rings', 10],
        ['03-heritage-gold', 10],
        ['05-sterling-silver', 10],
        ['gold-film'],
        ['08-diamond-earrings', 10],
        ['12-store-services', 12],
      ],
    },
    {
      name: 'Bridal Collection',
      items: [
        ['bridal-film'],
        ['04-bridal-collection', 12],
        ['07-gold-bangles', 10],
        ['03-heritage-gold', 10],
        ['02-solitaire-diamond-rings', 10],
      ],
    },
    {
      name: 'Festive Offers',
      items: [
        ['09-festive-offer', 12],
        ['diamond-film'],
        ['06-diamond-bracelets', 10],
        ['08-diamond-earrings', 10],
        ['09-festive-offer', 12],
      ],
    },
    {
      name: 'Silver and Everyday',
      items: [
        ['05-sterling-silver', 10],
        ['11-everyday-gold', 10],
        ['10-coloured-gemstones', 10],
        ['12-store-services', 12],
      ],
    },
  ] as { name: string; items: [media: string, seconds?: number][] }[],

  groups: [
    { name: 'Showroom Screens', playlist: 'Everyday Showcase' },
    { name: 'Bridal Counters', playlist: 'Bridal Collection' },
  ],

  schedules: [
    {
      name: 'Weekday Mornings',
      playlist: 'Silver and Everyday',
      group: 'Showroom Screens',
      days: [1, 2, 3, 4, 5],
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      startTime: '10:30',
      endTime: '13:00',
      priority: 2,
    },
    {
      name: 'Weekend Bridal',
      playlist: 'Bridal Collection',
      group: 'Showroom Screens',
      days: [6, 7],
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      startTime: '11:00',
      endTime: '18:00',
      priority: 3,
    },
    {
      name: 'Festive Evenings',
      playlist: 'Festive Offers',
      group: 'Showroom Screens',
      days: [5, 6, 7],
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      startTime: '17:00',
      endTime: '20:30',
      priority: 5,
    },
  ],

  /** example.com never receives email. Passwords are generated when the users are created. */
  users: [
    { name: 'Ananya Demo', email: 'ananya@example.com', role: 'org_admin' },
    { name: 'Kabir Demo', email: 'kabir@example.com', role: 'viewer' },
  ] as { name: string; email: string; role: OrganizationRole }[],
};
