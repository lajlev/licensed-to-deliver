// Places for the police hunt (Aarhus). Resolved to world positions by systems/police/Places.js.
//   hideouts   real multi-storey car parks (P-hus): stay still, out of sight, and heat drops fast.
//   workshops  FICTIONAL paint shops: drive in unseen, pay the fee, heat is cleared.
//   impound    FICTIONAL pound ("Politiets Bilpund") where a confiscated own vehicle waits for you.
// `at` = landmark id of the map, `street` = a street name of the map (midpoint of its longest road).
export const HIDEOUTS = [
  { id: 'bruuns', name: 'Bruuns Galleri P-hus', at: 'bruuns' },
  { id: 'salling', name: 'Salling P-hus', at: 'salling' },
  { id: 'navitas', name: 'Navitas P-hus', street: 'Inge Lehmanns Gade' },
  { id: 'dokk1', name: 'Dokk1 P-kælder', at: 'dokk1' },
];

export const WORKSHOPS = [
  { id: 'lakvaerk', name: 'Rask Lakværksted', at: 'trojborg' },
  { id: 'folie', name: 'Skygge Auto & Folie', at: 'godsbanen', dx: 160, dy: 120 },
  { id: 'farve', name: 'Farvemester Brabrand', at: 'friheden' },
];

export const IMPOUND = { id: 'pund', name: 'Politiets Bilpund', at: 'godsbanen', dx: -140, dy: 90 };

/** The respawn point after a bust is the `policeStation` landmark (Aarhus Politigården, Ridderstræde). */
export const POLICE_STATION_NAME = 'Politigården, Ridderstræde';
