// Public live-stream candidates; runtime availability is not guaranteed.
// Official player links are the fallback. See README audio notes before release.
// Never proxy, download or bundle broadcasts with the game.
export const RADIO_STATIONS = [
  {
    id: 'gofm', cities: ['aarhus'], name: 'go!FM · Aarhus',
    url: 'https://radioserver.dk/gofm',
    page: 'https://radio.side-walk.dk/webplayer/gofm',
  },
  {
    id: 'dr-p3', cities: ['aarhus'], name: 'DR P3 · Danmark',
    url: 'https://live-icy.dr.dk/A/A05H.mp3',
    page: 'https://www.dr.dk/lyd/live/p3',
  },
  {
    id: 'dr-p4-ostjylland', cities: ['aarhus'], name: 'DR P4 · Østjylland',
    url: 'https://live-icy.dr.dk/A/A14H.mp3',
    page: 'https://www.dr.dk/lyd/live/p4aarhus',
  },
  {
    id: 'nrk-p1', cities: ['oslo'], name: 'NRK P1 · Norge',
    url: 'https://lyd.nrk.no/nrk_radio_p1_ostlandssendingen_mp3_h',
    page: 'https://radio.nrk.no/direkte/p1',
  },
  {
    id: 'nrk-p3', cities: ['oslo'], name: 'NRK P3 · Norge',
    url: 'https://lyd.nrk.no/nrk_radio_p3_mp3_h',
    page: 'https://radio.nrk.no/direkte/p3',
  },
];

/** Stations for one city (entries without `cities` play everywhere). Aarhus keeps its original three. */
export const stationsFor = (cityId = 'aarhus') => RADIO_STATIONS.filter((s) => !s.cities || s.cities.includes(cityId));
