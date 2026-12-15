// Per-city content that the shared systems read at run time. The game is written against ONE active city:
// GameScene.init calls applyCity(cityId) before any system is built. Aarhus values are the defaults declared in
// the data files (missions.js, tasks.js, hideouts.js, ...); applyCity() restores them and then layers the city's
// overrides on top, mutating those exported objects in place so every importer sees the change.
//
// Things that only need a name or a landmark id live in CITY (read with CITY.xxx). Lists and tuning tables that already
// exist as data files (TEMPLATES, COURIER.hubs, EVENT_RULES, PARKS, HIDEOUTS, WORKSHOPS, IMPOUND, SOS, RACK_SITES, ...)
// are patched in place. Landmark ids refer to map.landmarks (scripts/landmarks*.mjs); missing ids are skipped by the callers.
import { TEMPLATES, COURIER } from './missions.js';
import { EVENT_RULES, PARKS } from './tasks.js';
import { HIDEOUTS, WORKSHOPS, IMPOUND } from './hideouts.js';
import { SOS } from './roadside.js';
import { T, RACK_SITES } from '../systems/traffic/config.js';

/** Live, per-city values (Aarhus by default). */
export const CITY = {
  id: 'aarhus',
  name: 'Aarhus',
  station: { id: 'aarhush', name: 'Aarhus H' }, //          main railway station (taxi rank, tourist pickup)
  library: { id: 'dokk1', name: 'Dokk1' }, //              library drop for the "library books" gig
  touristSpots: ['aros', 'domkirke', 'gamleby', 'dokk1'], // landmarks a tourist wants to see
  taxiPlaces: ['dokk1', 'aros', 'radhus', 'domkirke', 'gamleby'], // extra landmarks as taxi destinations
  kitchen: { name: 'Aarhus Street Food kitchen' }, //     pickup of the lunch-rush job
  taxiRankName: 'Aarhus H taxi rank',
  challengeDistrict: 'Frederiksbjerg', //                 district of the "3 orders in ..." challenge
  ringStreetRe: /ringgade/i, //                           street whose junctions form the ring-road challenge
  reachIds: ['dokk1', 'aros', 'radhus', 'domkirke', 'aarhush', 'salling', 'train', 'godsbanen', 'streetfood', 'bruuns'],
  slotAreas: ['latiner', 'jaegergard'], //                landmarks whose bars get slot machines
  shopRe: /netto|brugsen|meny|kvickly|salling|irma|købmand|kobmand|superkiosk/i, // grocery gig pickups
  scratchRe: /kiosk|nærbutik|kolonial|brugsen|letkøb|netto|føtex|kvickly|meny|købmand|365discount/i, // scratch-card vendors
  placeLandmarks: ['dokk1', 'aros', 'radhus', 'domkirke', 'gamleby', 'godsbanen', 'salling', 'bruuns', 'train', 'friheden', 'ceres', 'aarhuso', 'havnebad', 'trojborg', 'osterpar', 'kon', 'streetfood', 'latiner', 'hospital'],
  policeStationName: 'Politigården, Ridderstræde',
  speedCameraRoads: [/^Randersvej/, /^Viborgvej/, /^Åboulevarden/, /Ringgade$/, /^Silkeborgvej/, /^Skanderborgvej/, /^Oddervej/, /^Grenåvej/,
    /^Paludan-Müllers Vej/, /^Marselis Boulevard/, /^Jyllands Allé/, /^Frederiks Allé/, /^Strandvejen/, /^Nørrebrogade/, /^Bernhardt Jensens Boulevard/],
  radio: ['gofm', 'dr-p3', 'dr-p4-ostjylland'],
};

const OSLO = {
  id: 'oslo',
  name: 'Oslo',
  station: { id: 'oslos', name: 'Oslo S' },
  library: { id: 'deichman', name: 'Deichman Bjørvika' },
  touristSpots: ['operaen', 'slottet', 'akershus', 'munch'],
  taxiPlaces: ['operaen', 'munch', 'deichman', 'radhus', 'slottet', 'akershus', 'nasjonalmuseet'],
  kitchen: { name: 'Barcode Street Food kitchen' },
  taxiRankName: 'Oslo S taxi rank',
  challengeDistrict: 'Grünerløkka',
  ringStreetRe: /^(ring 1|ring 2|ring 3|ring)$|^(Kirkeveien|Pilestredet|Sannergata|Ullevålsveien|Trondheimsveien)$/i,
  reachIds: ['operaen', 'munch', 'deichman', 'radhus', 'oslos', 'slottet', 'akershus', 'stortinget', 'nasjonalmuseet', 'barcodefood', 'steenstrom', 'spektrum'],
  slotAreas: ['grunerlokka', 'storgata'],
  shopRe: /kiwi|meny|coop|joker|bunnpris|spar\b|narvesen|extra|mix|nærbutikk|dagligvare/i,
  scratchRe: /kiosk|narvesen|kiwi|joker|bunnpris|coop|nærbutikk|7-eleven|mix/i,
  placeLandmarks: ['operaen', 'munch', 'deichman', 'radhus', 'domkirke', 'slottet', 'akershus', 'stortinget', 'nationaltheatret', 'nasjonalmuseet', 'oslos', 'astrup', 'akerbrygge', 'steenstrom', 'oslocity', 'barcodefood', 'spektrum', 'vulkan', 'folketeatret', 'sorenga', 'hospital'],
  policeStationName: 'Oslo politihus, Grønland',
  speedCameraRoads: [/^Trondheimsveien/, /^Kirkeveien/, /^Ring/, /^Mosseveien/, /^Dronning Eufemias gate/, /^Schweigaards gate/, /^Sannergata/, /^Ullevålsveien/, /^Pilestredet/, /^Grønlandsleiret/, /^Maridalsveien/, /^Sinsenveien/, /^Bogstadveien/, /^Frognerveien/, /^Drammensveien/, /^Akersgata/, /^Karl Johans gate/],
  radio: ['nrk-p1', 'nrk-p3'],
};

const PATCH = {
  oslo: {
    city: OSLO,
    courierHubs: ['grunerlokka', 'thorvald', 'barcodefood', 'karljohan', 'storgata', 'groenlandsleiret'],
    templates: {
      foodRush: { hub: 'grunerlokka', hubRadius: 1500 },
      movingHelp: { hub: 'groenland', hubRadius: 3000 },
      taxiFare: { from: 'oslos' },
      smuggle: { from: 'schweigaards', drops: ['groenland', 'karljohan', 'thorvald', 'trondheimsveien', 'barcodefood', 'vulkan', 'toyen', 'majorstuen'] },
      hotCar: { from: 'schweigaards', drops: ['groenland', 'trondheimsveien', 'thorvald', 'toyen', 'vulkan', 'sorenga', 'majorstuen'] },
      stealModel: { garages: ['groenland', 'trondheimsveien', 'schweigaards', 'bogstadveien'] },
    },
    events: {
      rain: { text: 'Rain over Oslo: courier demand is up everywhere and the trams and roads are slippery.' },
      concert: { places: ['spektrum', 'vulkan', 'operaen'] },
      match: { places: ['spektrum'], label: 'Derby night', name: 'Derby night', text: 'The derby is over at Oslo Spektrum: fans everywhere, orders and fares to match.' },
      barRush: { places: ['grunerlokka', 'storgata'] },
      xmas: { places: ['karljohan'], title: 'Julemarked på Karl Johans gate', text: 'The Christmas market is open on Karl Johans gate: gifts, mulled wine and foot traffic.' },
    },
    parks: [
      { name: 'Slottsparken', lat: 59.9177, lon: 10.7285 },
      { name: 'St. Hanshaugen', lat: 59.9273, lon: 10.7414 },
      { name: 'Sofienbergparken', lat: 59.9229, lon: 10.7655 },
      { name: 'Botanisk hage', lat: 59.9179, lon: 10.7706 },
    ],
    hideouts: [
      { id: 'oslocity', name: 'Oslo City P-hus', at: 'oslocity' },
      { id: 'akerbrygge', name: 'Aker Brygge P-kjeller', at: 'akerbrygge' },
      { id: 'opera', name: 'Operaen P-kjeller', at: 'operaen' },
      { id: 'barcode', name: 'Barcode P-hus', at: 'barcodefood' },
    ],
    workshops: [
      { id: 'lakkverksted', name: 'Rask Lakkverksted', at: 'groenland' },
      { id: 'folie', name: 'Skygge Bil & Folie', at: 'vulkan', dx: 160, dy: 120 },
      { id: 'farve', name: 'Fargemester Alna', at: 'toyen' },
    ],
    impound: { id: 'pund', name: 'Politiets Bilopplag', at: 'schweigaards', dx: -140, dy: 90 },
    sos: { name: 'Fjord Veihjelp', depot: 'schweigaards', depotName: 'Sørenga depot' },
    cycCentre: 'radhus',
    rackSites: [
      { id: 'oslos', lm: 'oslos', racks: 4, spread: 90 },
      { id: 'deichman', lm: 'deichman', racks: 3, spread: 70 },
      { id: 'grunerlokka', lm: 'grunerlokka', racks: 3, spread: 90 },
      { id: 'uni', ll: [59.9168, 10.7370], racks: 4, spread: 100 }, // Universitetet i Oslo, Karl Johan area
      { id: 'karljohan', lm: 'karljohan', racks: 3, spread: 90 },
      { id: 'radhus', lm: 'radhus', racks: 2, spread: 70 },
    ],
  },
};

const BASE = {
  courierHubs: COURIER.hubs.slice(),
  templates: Object.fromEntries(Object.entries(TEMPLATES).map(([k, v]) => [k, { ...v }])),
  events: EVENT_RULES.map((r) => ({ kind: r.kind, places: r.places && r.places.slice(), text: r.text, name: r.name })),
  parks: PARKS.map((p) => ({ ...p })),
  hideouts: HIDEOUTS.map((h) => ({ ...h })),
  workshops: WORKSHOPS.map((w) => ({ ...w })),
  impound: { ...IMPOUND },
  sos: { name: SOS.name, depot: SOS.depot, depotName: SOS.depotName },
  cycCentre: T.CYC_CENTRE,
  rackSites: RACK_SITES.map((r) => ({ ...r })),
  city: { ...CITY },
};

const replace = (arr, items) => { arr.length = 0; arr.push(...items.map((x) => ({ ...x }))); };

/** Switch every per-city table to `cityId` (defaults to Aarhus). Idempotent; call before building a world's systems. */
export function applyCity(cityId = 'aarhus') {
  const P = PATCH[cityId] || {};
  Object.assign(CITY, BASE.city, P.city || {});
  COURIER.hubs = (P.courierHubs || BASE.courierHubs).slice();
  for (const [k, v] of Object.entries(BASE.templates)) Object.assign(TEMPLATES[k], v, P.templates?.[k] || {});
  for (const rule of EVENT_RULES) {
    const b = BASE.events.find((e) => e.kind === rule.kind) || {};
    const o = P.events?.[rule.kind] || {};
    rule.places = o.places || b.places;
    rule.text = o.text || b.text;
    rule.name = o.name || b.name;
    rule.label = o.label || null;
    rule.title = o.title || null;
  }
  replace(PARKS, P.parks || BASE.parks);
  replace(HIDEOUTS, P.hideouts || BASE.hideouts);
  replace(WORKSHOPS, P.workshops || BASE.workshops);
  Object.assign(IMPOUND, BASE.impound, P.impound || {});
  Object.assign(SOS, BASE.sos, P.sos || {});
  T.CYC_CENTRE = P.cycCentre || BASE.cycCentre;
  replace(RACK_SITES, P.rackSites || BASE.rackSites);
}
