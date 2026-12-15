# Landmark rooftop art

Original top-down rooftop sprites for famous Aarhus buildings, generated with the OpenAI Images API (12 generations, no retries). Style prompt: late-1990s top-down overhead city game, straight-down orthographic, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no text, no logos.
Roofs use `gpt-image-2` (opaque, edge to edge). The stadium and cranes use `gpt-image-1.5` with a transparent background. Originals live in `art-source/landmarks/`; game-ready copies (max 640-768 px, trimmed for the transparent ones) are here. `manifest.json` (own manifest, loaded by BootScene as texture keys `lmart-<key>`) lists them.

Fitting: `scripts/build-map.mjs` matches each landmark to an OSM footprint (see `LANDMARK_BUILDINGS` in `scripts/landmarks.mjs`; by OSM id, then name, then coordinates). `MapRenderer` fits the sprite to the footprint's oriented bounding box, rotated to its long axis, and clips it to the polygon on a canvas texture. `swatch` landmarks (Isbjerget, Den Gamle By, Godsbanen) use the sprite as a roof texture per footprint (random crop). Overlays (Ceres Park, container cranes) are stamped by coordinate; the cranes snap to the nearest quay edge.

| key | mode | OSM match |
|---|---|---|
| lm_aros | fit | way 23568150 |
| lm_dokk1 | fit | way 522107914 |
| lm_domkirke | fit | way 254079854 |
| lm_radhus | fit | way 428972747 |
| lm_isbjerget | swatch | ways 446730040, 446730041, 329409873 (jagged high-rises on Aarhus Ø) |
| lm_gamleby | swatch | 97 footprints inside area way 143766187 |
| lm_salling | fit | way 107363057 |
| lm_aarhush | fit | way 231436752 |
| lm_musikhuset | fit | relation 21395181 |
| lm_godsbanen | swatch | way 1415158056 (ZIGZAG huset) |
| lm_ceres | overlay | approx coordinates (no OSM building) |
| lm_cranes | overlay, quay | nearest sea edge to the container harbour |
| lm_vorfrue | fit | Vor Frue Kirke (near coordinates) |
| lm_teater | fit | Aarhus Teater (name) |
| lm_ridehuset | fit | Ridehuset (name) |
| lm_bruuns | fit | Bruuns Galleri (name) |
| lm_lighthouse | fit | Lighthouse tower, Aarhus Ø (name) |
| lm_vaeksthus | fit | Botanisk Have greenhouses, Væksthusene (name) |
| lm_kirke | fit | generic church roof for every footprint named `*kirke` (9 churches) |
| lm_uni | swatch | university buildings (kind 8) within 420 m of Universitetsparken |
| lm_aarhuso | swatch | modern apartment blocks within 330 m of Havnehusene, Aarhus Ø |
| lm_latiner | swatch | old houses within 230 m of Latinerkvarteret |
| lm_friheden | overlay | Tivoli Friheden park (14 OSM footprints under it are hidden) |

City-art pass: `gpt-image-1.5` is not listed by the API on this key, so lm_friheden was generated with `gpt-image-2` on a flat magenta background and chroma-keyed to transparency locally. New files are quantised to 256 colours. Swatch/generic entries come first in `LANDMARK_BUILDINGS` so later specific ones override them; entries with `label: null` do not show a `Near ...` label.

## Prompts

### `lm_aarhush`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A railway station roof: long grey-green vaulted train-hall roof running left to right over the middle, with several parallel railway tracks and platform edges visible emerging at both ends, station building flat roof section with vents at the top, long axis horizontal. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_aros`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A square modern art museum roof: a flat white and light grey roof with a large circular glass skylight ring on it, the ring edge shows a rainbow of saturated colours (red, orange, yellow, green, blue, violet) around a round opening, plus small roof vents and a thin parapet edge. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_ceres`
- model `gpt-image-1.5`, 1536x1024, quality medium, background transparent
- A football stadium seen from directly above: an oval stadium bowl with a bright green striped grass pitch with white line markings in the centre, running track ring in red, grandstand roofs in grey and blue all around, floodlight masts. Stadium centred, long axis horizontal, isolated on a fully transparent background, no ground, no shadow. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_cranes`
- model `gpt-image-1.5`, 1536x1024, quality medium, background transparent
- Two big container harbour gantry cranes seen from directly above, lying side by side parallel to each other, long steel booms stretching horizontally across the image, red and grey steel lattice, trolley, small orange cabins, stacks of colourful shipping containers beneath one boom, isolated on a fully transparent background, no ground, no water, no shadow. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_dokk1`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A large angular low harbourside library roof: faceted slanted grey-silver roof panels with a bold diagonal triangular pattern, a few big skylights and a lighter parapet edge, long axis horizontal. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_domkirke`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A long Gothic cathedral roof in a cross shape: dark steep slate-red tiled ridge roof running left to right along the nave with a transept crossing it, a square west tower at the left end topped by a green copper spire with a cross, buttresses along the edges, long axis horizontal. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_gamleby`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A dense cluster of old half-timbered town houses seen from above: many small steep red clay-tile roofs and some mustard and brown tiled roofs with visible ridge lines, tiny chimneys and dormers, tightly packed like an old market town. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_godsbanen`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. An old freight yard cultural centre: a cluster of angular industrial warehouse roofs, sawtooth glazed roof sections, corrugated rusty red and grey-blue metal panels, old rail tracks in between, a zigzag pattern. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_isbjerget`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. Roof of a seafront apartment complex shaped like jagged white icebergs: bright white faceted angular roof planes with slight blue-white shading, rows of small bright blue balcony rectangles along the edges, a few rooftop terraces. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_musikhuset`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A concert hall roof: large flat dark roof with a bright glass foyer skylight in teal-blue glass panels with a grid pattern along the front edge, and a sloping copper-grey roof section, vents, long axis horizontal. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_radhus`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A modernist town hall roof clad in pale grey-white marble slabs with flat roof sections, a tall slender square clock tower in one corner seen from above with a dark clock-face-less top and a small cap, rooftop vents. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_salling`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A department store roof: flat grey roof with a rooftop terrace area with wooden decking, a glass balustrade railing, small tables and green potted trees, a glass dome skylight, air-conditioning units and vents. Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated palette, hard pixel edges, no perspective, no text, no letters, no logos. 

### `lm_vorfrue`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A medieval Gothic brick church roof in a cross shape: long steep red-brown clay tile nave roof running left to right with ridge line, a shorter transept crossing it, a rounded apse at the left end, a small square white-plastered tower with a dark green copper pyramid cap at the right end, small stone-grey gutter edges.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_teater`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A grand old theatre roof: large green-patina copper roof planes with raised seams, a tall central stage-house block with a flat dark roof, a rounded copper dome over the foyer at one end, a small lantern skylight, ornamental lightly lighter edge borders.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_ridehuset`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A long old riding-hall building roof: a long steep red clay-tile roof with clear ridge line running left to right, a few small dormer windows along the ridge, one small central cupola with a dark green cap, a lighter yellow-brick parapet edge.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_bruuns`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A large shopping centre roof: mostly flat pale grey roof with big rows of glass skylight strips in blue-green glass, ventilation units and chimneys, a circular glass atrium dome in the middle, white painted parking-bay lines on part of a rooftop deck with a few small parked cars, a red accent stripe along one edge.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_lighthouse`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A tall modern residential tower roof, bright white concrete, stepped terraces and rooftop garden pockets with small green trees, a dark glass lantern skylight in the centre, a crisp chamfered edge, subtle light-blue shading on the facets.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_vaeksthus`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A botanical garden greenhouse complex roof: several connected glass-roof houses with white metal frames in a grid pattern, pale blue-green translucent glass, a taller central palm house with a rounded barrel glass roof, green tropical plants faintly visible through the glass, a small white-framed side wing.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_kirke`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A small Danish parish church roof: steep ridge roof running left to right clad in green-patina copper panels with seams, a short transept, a square tower end with a pointed green copper cap and a tiny gold cross, thin white gutter edges.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_uni`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A cluster of 1930s university buildings seen from above: yellow brick buildings with low-pitched dark red-brown tile roofs and flat pale roof sections, ridge lines running left to right, ochre-yellow and warm mustard tones, small skylights, tidy parapets, no text.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_aarhuso`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A dense modern waterfront apartment district seen from above: flat white and light grey roofs with rooftop terraces, wooden decking, sedum green roof patches, solar panel rows, small blue glass skylights, clean geometric blocks, crisp parapet lines, light grey and white palette with a few blue and green accents.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_latiner`
- model `gpt-image-2`, 1024x1024, quality medium, background auto
- Pure bird's-eye view looking straight down at the ROOF of a building, the roof fills the entire image edge to edge, rectangular frame, no ground, no street, no surroundings, no shadow outside, no perspective, no walls visible. A dense cluster of old Danish town houses seen from above: steep red clay-tile roofs in many warm terracotta and brick-red shades with visible tile rows and ridge lines running left to right, small black chimneys, a few dormer windows, a few mustard-yellow and slate-grey roof sections, mossy weathering.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.

### `lm_friheden`
- model `gpt-image-2`, 1536x1024, quality medium, background auto
- An amusement park seen from directly above: a large Ferris wheel with colourful gondolas in the centre, a wooden roller coaster track loop, a carousel with a striped red and white canopy roof, small striped kiosk roofs, paths of beige paving, flower beds, a small blue pond, scattered green trees. Park centred, placed on a flat solid pure magenta (#FF00FF) background that fills the rest of the image, no shadow.  Late-1990s top-down overhead city game art, straight-down orthographic camera, chunky detailed pixel art, gritty saturated urban palette, hard pixel edges, no text, no letters, no logos.


## Oslo pass

Generated with `scripts/art/generate.mjs scripts/art/oslo-prompts.mjs art-source/landmarks-oslo` (gpt-image-2, quality medium, one generation per sprite, no retries; prompts are in `scripts/art/oslo-prompts.mjs`), then `python3 -I scripts/art/process-oslo.py` (max 640 px, 192 colours, manifest entries). All are opaque roofs (no transparency needed). Matching rules are in `scripts/landmarks-oslo.mjs`.

| key | mode | match |
|---|---|---|
| lm_osl_opera | fit | Operahuset w810259696 |
| lm_osl_munch | fit | Munchmuseet w545260792 |
| lm_osl_deichman | fit | Deichman Bjørvika w621094378 |
| lm_osl_radhus | fit | Oslo rådhus w24900009 |
| lm_osl_slottet | fit | Det kongelige slott r12267199 |
| lm_osl_akershus | fit | Akershus slott r13931023 |
| lm_osl_stortinget | fit | Stortinget w29132806 |
| lm_osl_domkirke | fit | Oslo domkirke w33204291 |
| lm_osl_nasjonalteatret | fit | Nationaltheatret w4368869 |
| lm_osl_oslos | fit | Oslo S w4390875 |
| lm_osl_nasjonalmuseet | fit | Nasjonalmuseet r13920125 |
| lm_osl_astrup | fit | Astrup Fearnley (near coordinates, Tjuvholmen) |
| lm_osl_akerbrygge | fit | Aker Brygge Shopping w92647224 |
| lm_osl_politihus | fit | Politihuset i Oslo w31405792 |
| lm_osl_barcode | swatch | 23 towers within 170 m of Barcode |
| lm_osl_gruner | swatch | brick blocks within 750 m of Grünerløkka |
| lm_osl_kvadratur | swatch | blocks within 420 m of Kvadraturen |
| lm_osl_frogner | swatch | villas and blocks within 650 m of Homansbyen/Frogner |

Key art `art/keyart/keyart_oslo_1280.png` (16:9 crop of a 1536x1024 generation) is the Oslo city card and backdrop.
