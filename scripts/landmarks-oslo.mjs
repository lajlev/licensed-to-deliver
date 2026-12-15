// Oslo: curated places, landmark rooftops and district seeds. Same exports as scripts/landmarks.mjs (see there for the
// field meanings); build with `node scripts/build-map.mjs --city oslo` -> public/maps/oslo.json.
// Landmark ids are shared with the game data (src/data/cityProfile.js, shop.js, contacts.js, ...), keep them in sync.
export const LANDMARKS = [
  { id: 'operaen', name: 'Operahuset', kind: 'culture', match: /^Operahuset i Oslo$/, fallback: [59.9075, 10.7527] },
  { id: 'munch', name: 'Munchmuseet', kind: 'culture', match: /^Munchmuseet$/, fallback: [59.9057, 10.7553] },
  { id: 'deichman', name: 'Deichman Bjørvika', kind: 'culture', match: /^Deichman Bjørvika$/, fallback: [59.9087, 10.7526] },
  { id: 'radhus', name: 'Oslo rådhus', kind: 'landmark', match: /^Oslo rådhus$/, fallback: [59.912, 10.7337] },
  { id: 'domkirke', name: 'Oslo domkirke', kind: 'landmark', match: /^Oslo domkirke$/, fallback: [59.9125, 10.7469] },
  { id: 'slottet', name: 'Det kongelige slott', kind: 'landmark', match: /^Det kongelige slott$/, fallback: [59.9172, 10.7272] },
  { id: 'akershus', name: 'Akershus festning', kind: 'landmark', match: /^Akershus slott$/, fallback: [59.9067, 10.7361] },
  { id: 'stortinget', name: 'Stortinget', kind: 'landmark', match: /^Stortinget$/, fallback: [59.913, 10.7401] },
  { id: 'nationaltheatret', name: 'Nationaltheatret', kind: 'culture', match: /^Nationaltheatret$/, fallback: [59.9144, 10.7343] },
  { id: 'nasjonalmuseet', name: 'Nasjonalmuseet', kind: 'culture', match: /^Nasjonalmuseet$/, fallback: [59.9116, 10.7288] },
  { id: 'oslos', name: 'Oslo S', kind: 'landmark', match: /^Oslo S$/, preferNode: true, fallback: [59.911, 10.7531] },
  { id: 'astrup', name: 'Astrup Fearnley Museet', kind: 'culture', match: /^NO-OSM-MATCH$/, fallback: [59.9079, 10.7236] },
  { id: 'akerbrygge', name: 'Aker Brygge', kind: 'shop', match: /^Aker Brygge Shopping$/, fallback: [59.9106, 10.728] },
  { id: 'steenstrom', name: 'Steen & Strøm', kind: 'shop', match: /^Steen & Strøm$/, fallback: [59.9118, 10.7429] },
  { id: 'oslocity', name: 'Oslo City', kind: 'shop', match: /^Oslo City$/, fallback: [59.9127, 10.7524] },
  { id: 'barcodefood', name: 'Barcode Street Food', kind: 'food', match: /^Barcode Street Food$/, fallback: [59.9084, 10.758] },
  { id: 'spektrum', name: 'Oslo Spektrum', kind: 'culture', match: /^Oslo Spektrum$/, fallback: [59.913, 10.7547] },
  { id: 'vulkan', name: 'Vulkan', kind: 'culture', match: /^Vulkan arena$/, fallback: [59.9224, 10.7511] },
  { id: 'folketeatret', name: 'Folketeatret', kind: 'culture', match: /^Folketeatret$/, fallback: [59.9143, 10.7504] },
  { id: 'barcode', name: 'Barcode', kind: 'landmark', match: /^Barcode$/, fallback: [59.9081, 10.7596] },
  { id: 'grunerlokka', name: 'Grünerløkka', kind: 'landmark', match: /^Grünerløkka$/, fallback: [59.9236, 10.7585] },
  { id: 'kvadraturen', name: 'Kvadraturen', kind: 'landmark', match: /^Kvadraturen$/, fallback: [59.9109, 10.7425] },
  { id: 'slottsparken', name: 'Slottsparken', kind: 'sport', match: /^Slottsparken$/, fallback: [59.9177, 10.7285] },
  { id: 'hanshaugen', name: 'St. Hanshaugen', kind: 'sport', match: /^St\. Hanshaugen$/, fallback: [59.9273, 10.7414] },
  { id: 'sorenga', name: 'Sørenga sjøbad', kind: 'sport', match: /Sørenga sjøbad/i, fallback: [59.9028, 10.7545] },
  { id: 'hospital', name: 'Lovisenberg sykehus', kind: 'hospital', match: /Lovisenberg diakonale sykehus/, fallback: [59.9334, 10.7473] },
  { id: 'police', name: 'Oslo politihus (Grønland)', kind: 'police', match: /^Grønland politistasjon$/, fallback: [59.9108, 10.7705] },
  { id: 'groenland', name: 'Grønland', kind: 'landmark', match: /^Grønland$/, fallback: [59.9125, 10.7621] },
  { id: 'toyen', name: 'Tøyen', kind: 'landmark', match: /^Tøyen$/, fallback: [59.917, 10.7691] },
  { id: 'majorstuen', name: 'Majorstuen', kind: 'landmark', match: /^Majorstuen$/, fallback: [59.9292, 10.7156] },
];

// Streets used as landmarks: position = a midpoint of the named OSM street.
export const STREET_LANDMARKS = [
  { id: 'karljohan', street: 'Karl Johans gate', name: 'Karl Johans gate', kind: 'landmark' },
  { id: 'storgata', street: 'Storgata', name: 'Storgata', kind: 'landmark' },
  { id: 'thorvald', street: 'Thorvald Meyers gate', name: 'Thorvald Meyers gate', kind: 'landmark' },
  { id: 'groenlandsleiret', street: 'Grønlandsleiret', name: 'Grønlandsleiret', kind: 'landmark' },
  { id: 'akersgata', street: 'Akersgata', name: 'Akersgata', kind: 'landmark' },
  { id: 'trondheimsveien', street: 'Trondheimsveien', name: 'Trondheimsveien', kind: 'landmark' },
  { id: 'schweigaards', street: 'Schweigaards gate', name: 'Schweigaards gate', kind: 'landmark' },
  { id: 'bogstadveien', street: 'Bogstadveien', name: 'Bogstadveien', kind: 'landmark' },
];

// International chains are skipped so POIs feel local (Norwegian chains stay out of courier pickups too).
export const POI_BLOCKLIST = [
  /mc ?donald/i, /burger king/i, /starbucks/i, /7-eleven/i, /^subway/i, /\bkfc\b/i, /domino/i, /pizza hut/i,
  /espresso house/i, /\blidl\b/i, /\baldi\b/i, /^h&m/i, /^zara/i, /circle k/i, /^shell/i, /^q8/i,
  /dunkin/i, /costa coffee/i, /peppes/i,
  /thon hotel/i, /scandic/i, /radisson/i, /clarion/i, /hotel/i,
];

// Taxi stand fallback when OSM has none within 120 m of this landmark.
export const TAXI_FALLBACK = { landmark: 'oslos', name: 'Oslo S taxi rank' };

// Swatch/generic entries first: later (specific) entries override them on shared footprints.
export const LANDMARK_BUILDINGS = [
  { id: 'kvadratur', lm: null, sprite: 'lm_osl_kvadratur', mode: 'swatch', label: null, around: [59.9108, 10.7415, 420, 80, 6000, [0, 2, 3, 5, 6]] },
  { id: 'frogner', lm: null, sprite: 'lm_osl_frogner', mode: 'swatch', label: null, around: [59.9215, 10.7225, 650, 80, 5000, [0, 2, 3, 4]] },
  { id: 'gruner', lm: null, sprite: 'lm_osl_gruner', mode: 'swatch', label: null, around: [59.9238, 10.7600, 750, 120, 5000, [0, 2, 3]] },
  { id: 'barcode', lm: 'barcode', sprite: 'lm_osl_barcode', mode: 'swatch', label: 'Barcode', around: [59.9081, 10.7593, 170, 300, 12000] },
  { id: 'opera', lm: 'operaen', sprite: 'lm_osl_opera', mode: 'fit', label: 'Operahuset', osmIds: ['w810259696'], name: /^Operahuset/, near: [59.9075, 10.7527, 80, 4000] },
  { id: 'munch', lm: 'munch', sprite: 'lm_osl_munch', mode: 'fit', label: 'Munchmuseet', osmIds: ['w545260792'], name: /^Munchmuseet$/, near: [59.9057, 10.7553, 60, 1500] },
  { id: 'deichman', lm: 'deichman', sprite: 'lm_osl_deichman', mode: 'fit', label: 'Deichman Bjørvika', osmIds: ['w621094378'], name: /^Deichman Bjørvika$/, near: [59.9087, 10.7526, 60, 2500] },
  { id: 'radhus', lm: 'radhus', sprite: 'lm_osl_radhus', mode: 'fit', label: 'Rådhuset', osmIds: ['w24900009'], name: /^Oslo rådhus$/, near: [59.912, 10.7337, 80, 4000] },
  { id: 'slottet', lm: 'slottet', sprite: 'lm_osl_slottet', mode: 'fit', label: 'Slottet', osmIds: ['r12267199'], name: /^Det kongelige slott$/, near: [59.9172, 10.7272, 90, 3000] },
  { id: 'akershus', lm: 'akershus', sprite: 'lm_osl_akershus', mode: 'fit', label: 'Akershus festning', osmIds: ['r13931023'], name: /^Akershus slott$/, near: [59.9067, 10.7361, 90, 1500] },
  { id: 'stortinget', lm: 'stortinget', sprite: 'lm_osl_stortinget', mode: 'fit', label: 'Stortinget', osmIds: ['w29132806'], name: /^Stortinget$/, near: [59.913, 10.7401, 60, 1500] },
  { id: 'domkirke', lm: 'domkirke', sprite: 'lm_osl_domkirke', mode: 'fit', label: 'Domkirken', osmIds: ['w33204291'], name: /^Oslo domkirke$/, near: [59.9125, 10.7469, 60, 800] },
  { id: 'nationaltheatret', lm: 'nationaltheatret', sprite: 'lm_osl_nasjonalteatret', mode: 'fit', label: 'Nationaltheatret', osmIds: ['w4368869'], name: /^Nationaltheatret$/, near: [59.9144, 10.7343, 60, 1500] },
  { id: 'oslos', lm: 'oslos', sprite: 'lm_osl_oslos', mode: 'fit', label: 'Oslo S', osmIds: ['w4390875'], near: [59.9109, 10.753, 100, 4000] },
  { id: 'nasjonalmuseet', lm: 'nasjonalmuseet', sprite: 'lm_osl_nasjonalmuseet', mode: 'fit', label: 'Nasjonalmuseet', osmIds: ['r13920125'], name: /^Nasjonalmuseet$/, near: [59.9116, 10.7288, 90, 4000] },
  { id: 'astrup', lm: 'astrup', sprite: 'lm_osl_astrup', mode: 'fit', label: 'Astrup Fearnley', name: /Astrup Fearnley/, near: [59.9069, 10.722, 70, 800] },
  { id: 'akerbrygge', lm: 'akerbrygge', sprite: 'lm_osl_akerbrygge', mode: 'fit', label: 'Aker Brygge', osmIds: ['w92647224'], near: [59.9106, 10.728, 80, 2500] },
  { id: 'politihus', lm: 'police', sprite: 'lm_osl_politihus', mode: 'fit', label: 'Politihuset', osmIds: ['w31405792'], near: [59.9108, 10.7705, 70, 2500] },
];

// Overlay landmarks (sprite by coordinate): none for Oslo, all landmarks have OSM footprints.
export const LANDMARK_OVERLAYS = [];

// Hand-set district seeds [name, lat, lon, reachBias]; OSM place nodes (data/oslo/osm-places.json) are merged on top.
// Oslo bydeler: Sentrum, Grünerløkka, Gamle Oslo, St. Hanshaugen, Frogner, Sagene.
export const DISTRICT_SEEDS = [
  ['Sentrum', 59.9125, 10.7420, 120],
  ['Grünerløkka', 59.9240, 10.7600, 160],
  ['Gamle Oslo', 59.9080, 10.7720, 150],
  ['Frogner', 59.9190, 10.7170, 160],
  ['St. Hanshaugen', 59.9265, 10.7400, 120],
  ['Sagene', 59.9340, 10.7500, 80],
];
