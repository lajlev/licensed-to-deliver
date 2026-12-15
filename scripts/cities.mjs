// Bounding boxes for cities the map pipeline knows about.
// Add a new city here, then run: npm run fetch-map -- <id> && npm run build-map -- <id>
export const CITY_BOUNDS = {
  aarhus: {
    name: 'Aarhus',
    // Centre, Latinerkvarteret, Åboulevarden, harbour + Aarhus Ø edge,
    // Frederiksbjerg, Trøjborg, the Aarhus Ø harbour basins, plus a southern strip for Tivoli Friheden
    // and Ceres Park.
    bbox: { south: 56.129, west: 10.182, north: 56.175, east: 10.236 },
  },
  oslo: {
    name: 'Oslo',
    // Sentrum, Kvadraturen, Aker Brygge/Tjuvholmen, Bjørvika (Operaen, Munch, Deichman), Grünerløkka, Grønland,
    // Tøyen/Gamle Oslo, Slottsparken, St. Hanshaugen and the Majorstuen edge. About 3.9 x 4.4 km.
    bbox: { south: 59.896, west: 10.712, north: 59.936, east: 10.782 },
    // Oslo trams are fetched and treated as bus-like routes (stops snapped to the drive graph).
    routeTypes: ['bus', 'tram'],
  },
};

/** City id from the command line: `--city oslo`, `--city=oslo` or a bare `oslo`; default aarhus. */
export function cityFromArgs(argv = process.argv.slice(2)) {
  const i = argv.findIndex((a) => a === '--city' || a.startsWith('--city='));
  if (i >= 0) return argv[i].includes('=') ? argv[i].split('=')[1] : argv[i + 1];
  return argv.find((a) => !a.startsWith('-')) || 'aarhus';
}
