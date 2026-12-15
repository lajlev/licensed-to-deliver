// City definitions. To add a city: add bounds in scripts/cities.mjs, run
// `npm run fetch-map -- <id> && npm run build-map -- <id>`, then add an entry
// here with `available: true`. Landmark ids refer to map.landmarks in the JSON.
// City-specific contacts live in data/contacts.js and shop items in data/shop.js.
export const CITIES = [
  {
    id: 'aarhus',
    name: 'Aarhus',
    country: 'Denmark',
    available: true,
    tagline: 'Smilets by. Cobbles, cargo bikes and a harbour full of cranes.',
    mapUrl: 'maps/aarhus.json',
    accent: 0xf2b134,
    spawn: 'radhus', // landmark id: new games start here
    hospital: 'hospital', // respawn after knock-out
    policeStation: 'police', // respawn after being busted
    keyart: 'main', // texture art:keyart:<id> (public/art/manifest.json), used as card image and backdrop
    currency: 'kr',
  },
  {
    id: 'oslo',
    name: 'Oslo',
    country: 'Norway',
    available: true,
    tagline: 'Fjord, trams and a white marble opera. Steep hills, cold wind, hungry customers.',
    mapUrl: 'maps/oslo.json',
    accent: 0x4da3ff,
    spawn: 'grunerlokka', // new games start in Grünerløkka (home is a basement room there, see data/home.js)
    hospital: 'hospital', // Lovisenberg
    policeStation: 'police', // Oslo politihus, Grønland
    keyart: 'oslo',
    currency: 'kr', // NOK
  },
  { id: 'odense', name: 'Odense', country: 'Denmark', available: false, tagline: 'Coming later.' },
  { id: 'kobenhavn', name: 'København', country: 'Denmark', available: false, tagline: 'Coming later.' },
];

export const getCity = (id) => CITIES.find((c) => c.id === id);
