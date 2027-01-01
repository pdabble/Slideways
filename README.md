# Slideways

A browser ice-racing game in the style of the Trophée Andros. Plain ES modules and three.js 0.170 from jsDelivr. No build step, no image or sound files: everything is drawn or synthesised at load.

## Run it locally

```bash
cd slideways && python3 -m http.server 8000
```

Then open http://localhost:8000. Modules do not load from a `file://` address.

## What is where

| File | What it holds |
| --- | --- |
| `js/tracks-data.js` | The ten tracks: control points, width, sky, trees, road surfaces, water; the downhill run as a list of pieces. Add a track here. |
| `js/ground.js` | Grip, drag and roughness of every ground from ice to asphalt, for studs, slicks and rain tyres; when a tyre floats on water. Grip numbers are set against real measurements, listed in the file. |
| `js/tyres.js` | Studs, slicks or rain tyres: what a track asks for, what the driver picked, and the figures the menu shows. |
| `js/water.js` | Stream, waterfall and pond: layout, look, boulders, and the wave simulation the cars disturb. |
| `js/cars-data.js` | The five cars and the rival liveries: mass, power, gears, rear-steer cam, tyres. |
| `js/physics.js` | 240 Hz car model: four studded tyres, 4WD with diffs, load transfer, rear steer, driving aids. |
| `js/ai.js`, `js/game.js` | Rivals; grid, laps, qualifying, results, ghost. |
| `js/replay.js`, `js/director.js`, `js/replay-ui.js` | The tape of the session and its playback; the TV cameras and the plan of cuts; graphics and controls over the replay. |
| `js/render.js` | Shader changes to three.js (soft shadows, mist, snow scattering, rim light, fine surface detail) and the scene pass: ambient occlusion, ice reflections, light shafts. |
| `js/world.js`, `js/effects.js`, `js/textures.js` | Scenery and the look of each track, snow spray, procedural textures. |
| `js/snowbank.js`, `js/bank-view.js` | Snow banks in three layers (soft, compacted, hard): what cars dig out, and how it is drawn. On the street circuit the same file answers for concrete blocks and stacks of tyres. |
| `js/damage.js`, `js/wreck.js` | What an impact does to a car, and how it looks: bent panels, loose and lost parts, broken lamps and glass. |
| `js/town.js` | The night town: houses, church, market, Christmas lights. |
| `js/bielsko.js`, `js/bielsko-map.js` | The old town of Bielsko-Biała: houses raised from their real outlines, the church, the Luther monument, the square; and the map itself. |
| `js/street.js`, `js/jabalia-map.js` | The street circuit in Jabalia: light, ground, road, concrete walls, cameras, echo; and the map it is made from. |
| `js/rubber.js`, `js/jabalia-rubber.js` | The rubbered-in racing line of Jabalia: the painter, and the five laps it paints from. |
| `js/camp.js`, `js/camp-life.js` | Its houses, roofs, shops, market and schools; and what lives there: people one by one, trees, washing, awnings, cables, parked cars, kites, the pond. |
| `js/camp-mat.js`, `js/camp-tex.js`, `js/surfaces.js` | How those houses are drawn in few draw calls; pictures of windows, shop fronts, signs and wall paintings; close-up tiles of asphalt, pavers, sand and block walls. |
| `js/neon.js`, `js/neon-map.js` | The neon city: light, wet ground, puddles, walls, sky; and the plan of its river, ramps and bridges. |
| `js/neon-city.js`, `js/neon-life.js`, `js/neon-tex.js` | Its houses, shops, signs, banners, bridges and railway; rain, crowd, steam, trains, traffic in the air; and the drawn signs, shop fronts and adverts. |
| `js/facade.js`, `js/baretree.js` | Plaster, tiles, windows, shop fronts and signs of those houses; bare trees and spruces. |
| `js/run.js`, `js/slope.js` | The downhill run: the road laid out from its pieces, the jump, what is bolted to the cars for speed; and the lie of the land on both sides. No rendering in either. |
| `js/descent.js`, `js/bank-run.js` | Its picture: sky above and below the clouds, the sea of clouds, piste, mountain, snowfall; and the snow banks, drawn only around the car. |
| `js/run-nature.js`, `js/run-scene.js`, `js/run-village.js`, `js/run-kit.js` | What stands along it: forest, ice towers, ice tunnel, rock arch; start hall, gates, nets, boards, finish arena; viaduct, train, village; and the bits they are built from. |
| `js/gearing.js` | Gear sets: how a car's six ratios are made longer, and what Automatic picks. |
| `js/shade.js` | The standing shadow of a whole town on ground, walls, spray and tyre marks when the sun is low. |
| `js/carmodel.js`, `js/cockpit.js`, `js/cameras.js` | Bodies, interiors and dials, cameras and look modes. |
| `js/arrival.js` | The flight to the car at the start of a session. |
| `js/silhouette.js` | Bodies of the Bouquetin and the Gerfaut: a smooth surface described by formulas, cut along exact outlines for windows, lamps, doors and ducts. |
| `js/carpaint.js`, `js/fittings.js`, `js/moulded.js` | Their paint schemes, glass and relief; lamps, mirrors, scoops, wings, wheels; cabin with cage, seat and driver, and the simpler version for a distance. |
| `js/exhaust.js` | Exhaust flames and the blue cone under load. |
| `js/input.js`, `js/ui.js`, `js/audio.js` | Keyboard, pad, wheel, touch; menus and calibration; sound. |
| `js/engine-sound.js` | The V6, the turbo, the straight-six and the high-revving four, rendered from firing pulses while the game loads. |
| `js/crash-sound.js` | Bodywork cracking, landing, scraping along and being run over. |
| `tools/maps.mjs`, `tools/laps.mjs` | Node checks: track layout; AI lap times, and AI times for the run. |
| `tools/rubber.mjs` | Drives the five cars round a track on slicks and writes down where each tyre scrubbed (`node tools/rubber.mjs jabalia js/jabalia-rubber.js`). Run it again if the lap changes. |

## Graphics levels

| | Low | Medium | High |
| --- | --- | --- | --- |
| Normal and roughness maps on ice, tyres, carbon | yes | yes | yes |
| Fine detail on snow, trim, cabin and scenery; light through snow; mist | | yes | yes |
| Shadows | simple blur | softer with distance | softer with distance |
| Ambient occlusion, bloom, screen-space ice reflections, shaded snow spray | | yes | yes |
| Flat mirror for the ice and the pond, light shafts and lamp cones, parallax on snow walls and ice, live reflections on your car | | | yes |

ACES tone mapping is on at every level. If the frame rate drops, the game first lowers the resolution, then switches off the extra passes. The levels are set in `TIERS` in `js/main.js`; each track's mist, glow, bloom and lamp strength in `LOOKS` in `js/world.js`.

## Handbrake

The real cars had none: Top Gear's test drive says so, and a French article says the rules banned it. The game adds one because it was asked for. It locks the rear wheels and frees them from the engine. Space, gamepad A, the touch button, or any lever or button set in wheel calibration.

## The start of a session

The camera begins about 200 m up the road, comes back along the track under arches and light strings, goes round the car and ends in the driver's seat, or in whichever view is chosen. The lights and the clock wait for it. Any key, button or tap goes straight to the car. A restart from the pause menu skips the flight, and so does a computer that asks for less motion. It can be switched off in the settings.

## Replay

Pause (Esc) or finish, then "Watch replay". The tape holds the current session only, 30 times a second for every car, up to 72 MB. Because the whole tape is known, the director can stand a camera where a car is about to be, check that nothing blocks the view (`World.sees`), and plan all cuts before playing. The session stays frozen underneath and comes back untouched.

## Automatic gearbox

It reads a smoothed wheel speed, waits before undoing a shift, and holds its gear while the car slides or the handbrake is on. Timings are in `AUTO` in `js/physics.js`; shift points per car in `js/cars-data.js`.

## Gear sets

The button beside "Car" in the menu (RB and LB on a gamepad) picks the gears, and every track remembers its own set. A set is named by the speed at which the engine reaches its limiter in top gear: the short box the car came with (about 140 km/h), 190, 240, 300 or 360 km/h. Automatic keeps the short box on the circuits and fits the longest on the downhill run. First gear is stretched less than sixth, so a car with long gears still gets off the line. The speedometer in the cockpit changes to one that reads far enough. The sets are in `SETS` in `js/gearing.js`.

## Tyres

The button beside the gears in the menu (Y on a gamepad) picks studs, slicks or rain tyres, and every track remembers its own choice. Automatic fits what the track asks for: slicks in Jabalia, rain tyres in the neon city, studs everywhere else. The rivals always drive on what the track asks for. The dialog shows how hard each tyre can push on the grounds of the chosen track, in g:

| | Studs | Slicks | Rain |
| --- | --- | --- | --- |
| Asphalt | 0.92 | 1.50 | 1.22 |
| Concrete pavers | 0.80 | 1.33 | 1.11 |
| Packed gravel | 0.71 | 0.87 | 0.83 |
| Sand | 0.59 | 0.65 | 0.67 |
| Wet street | 0.68 | 0.59 | 1.07 |
| Wet concrete | 0.59 | 0.45 | 0.94 |
| Packed snow | 0.68 | 0.18 | 0.28 |
| Ice | 0.85 | 0.09 | 0.11 |

Slicks are 27.6 cm wide in front and 36.8 cm behind, half as wide again and twice as wide as the first set in the game, and stand 7 to 12 cm out of the bodywork (`WIDE` in `js/cars-data.js`). They slip less before they let go (their best is at 2 to 3% of slip), leave black marks, smoke and howl. Any dry road gives a road tyre 1.0 to 1.3 ([Michelin](https://docenti.ing.unipi.it/~a005973/Michelin_Tire_Grip.pdf)); smooth ice gives rubber 0.05 to 0.19 ([Virginia Tech](https://vtechworks.lib.vt.edu/bitstream/handle/10919/113810/Tread%20Rubber%20Compound%20Experimental%20Testing%20on%20Ice_Accepted%20Version.pdf?sequence=1)). Real racing slicks reach about 1.8 ([Motor Sport Magazine](https://www.motorsportmagazine.com/archive/article/july-1999/51/the-slick-tyre/)); these stay below that, because the streets are dusty. What the extra width is worth, about 15%, is worked out from how grip grows with load ([tyre load sensitivity](https://en.wikipedia.org/wiki/Tire_load_sensitivity)), not measured. Dry packed gravel gives a road tyre 0.55 to 0.85 ([Baker's table](https://saferroadsconference.com/wp-content/uploads/2016/05/4-MARKS-C-Pavement-skid-resistanceFP.pdf)). They are `GROUND` and `SLICK` in `js/ground.js`.

Rain tyres are as wide as the slicks, with deep grooves. In Formula 1 full wets take over when laps are 18 to 20% slower than in the dry ([Motorsport.com](https://www.motorsport.com/f1/news/what-pirelli-wants-to-change-about-the-f1-tyre-nobody-ever-uses-/10735569/)), and grip in a bend goes with the square of the speed, so they get 0.7 of a slick's dry grip on a wet street. Puddles come on top (`afloat` in `js/ground.js`): a smooth tyre floats at about 10.35 times the root of its pressure in psi, in mph ([NASA](https://ntrs.nasa.gov/api/citations/19640000612/downloads/19640000612.pdf)); here it begins at about 50 km/h. A Formula 1 wet moves up to 85 litres a second ([Pirelli](https://www.pirelli.com/global/en-ww/race/racingspot/wanted-a-monsoon-tyre-50346/)), so rain tyres hold on to about twice that speed. Nobody seems to have measured racing tyres on every one of these grounds, so the figures in between are worked out from those.

## Engine sound

`ENGINES` in `js/engine-sound.js` sets the share of each octave (`loud`, `shut`), taken from the sound of the onboard recordings below, and how strongly single bangs are felt (`grit`), which is the rasp.

## Crash sound

Racing silhouettes wear [fibreglass or carbon bodywork](https://ligierautomotive.com/en/consultancy/racing/), and [how fast a knock dies away](https://www.cs.ubc.ca/labs/lci/papers/docs2000/pai-KlaPai00.pdf) is a strong cue to what was struck. So nothing in `js/crash-sound.js` rings: a part cracks and tears off, slaps down at each bounce with the speed it really lands at, scrapes until it stops, and gets a heavier blow when a car runs into it. Snow and sand muffle all of this. Impacts go past the main mix in `js/audio.js`, and everything else ducks under them for about a tenth of a second.

## Real figures and estimates

From published sources: about 340 to 360 hp, 950 to 1,130 kg, a 3.0 V6 in the middle or two electric motors, four-wheel drive, six-speed sequential, 250 studs per tyre on narrow 16-inch wheels, circuits of 800 to 1,000 m. The rear steering joins only after about a quarter turn of the wheel and turns against the fronts.

From the 2011 press kit (archive.org, `manualzilla-id-6408764`): qualifying is four laps added together, run twice with only the better heat counting; it gives 80% of the points and the final 20%. On Jabalia it is two laps, because one takes a minute and a half. Real finals are ten laps; the game defaults to six. The real points table was not found, so `POINTS` is invented.

From three onboard videos on Dailymotion (Val Thorens x187ffd, Lans-en-Vercors x1ap4lu, xwy0ak): one flying lap of Val Thorens takes 47.9 s; in the hairpins the inside wall crosses in front of the nose at a nearly constant distance, so the car is travelling 60 degrees or more away from where it points; the walls are vertical cuts of dirty ice with clean snow on top, marked with orange dye; drivers rest one hand on the gear lever.

Measured from the motion of the scenery in the Val Thorens onboard (camera fixed to the car, lens calibrated so that a lap turns 360 degrees), over three laps: before a hairpin the car spins at 70 to 100 degrees a second for about a second while it still travels nearly straight, holds roughly 60 to 80 degrees for about two seconds, then straightens on the way out. It is more than 25 degrees sideways for 37% of the lap. Angles above 60 degrees are uncertain and probably read high. `SLIDE` in `js/ai.js` and `CATCH` in `js/physics.js` follow this; the computer drivers reach 30%.

Estimated, because no published number was found: maximum rear-wheel angle (13 to 17 degrees here), ice grip and how little of it a sliding studded tyre loses (tuned to those lap times and slide angles), spring and damper rates, aerodynamics.

## The Bouquetin Six and the Gerfaut 16S

| | Bouquetin Six | Gerfaut 16S |
| --- | --- | --- |
| Type | compact crossover | low five-door hatch |
| Engine | 3.0 straight-six, 345 hp at 7,300, 362 Nm at 5,500, limit 7,800 | 2.5 four, 320 hp at 8,600, 294 Nm at 6,900, limit 9,000 |
| Weight, share on the front wheels | 1,060 kg, 46% | 960 kg, 47% |
| Length, width | 4.00 m, 1.92 m | 3.97 m, 1.86 m |
| Wheelbase, track width | 2.50 m, 1.69 m | 2.54 m, 1.64 m |
| 0 to 100 km/h on the game's ice | 4.3 s | 4.2 s |

What they are based on:

- Alain Prost drove a Toyota Auris with a 3.0 V6 in winter 2008/09 ([Journal de l'Automobile](https://journalauto.com/constructeurs/toyota-lequipe-a-battre/)) and a Dacia Duster from December 2009: 350 hp at 7,500 rpm, 360 Nm at 5,500 rpm, 4,001 mm long, 1,900 mm wide, 1,690 mm track, six-speed Sadev ([PistonHeads](https://www.pistonheads.com/news/general-pistonheads/prost-to-run-dacia-ice-racer/21050)). The Gerfaut takes its proportions and gold paint from photographs of the Auris, the Bouquetin its size and stance from the Duster.
- The rules of the V6 era: body no longer than 4 m, engine behind the seats, the same six gear ratios for everyone ([Journal de l'Automobile](https://journalauto.com/constructeurs/trophee-andros-force-15)); 1,030 kg, 3.0 V6, 340 hp, four-wheel drive and steering ([Motor1](https://fr.motor1.com/news/133600/trophee-andros-top5-courses-glace/)).
- Jean-Philippe Dayraut won in 2013 and 2014 with a Mini Countryman ([Wikipedia](https://en.wikipedia.org/wiki/Mini_Countryman)). No source was found for its engine.
- The straight-six follows BMW's S54: 3.2 litres, 343 hp at 7,900 rpm, 355 Nm at 4,900 rpm ([Wikipedia](https://en.wikipedia.org/wiki/BMW_S54)). A six-cylinder BMW M2 did race in the series, with about 340 hp ([Le Blog Auto](https://www.leblogauto.com/2016/11/trophee-andros-2017-dayraut-bmw-m2-cmr.html)).
- The four follows BMW's S14 in racing form, 300 hp at 8,200 rpm ([Supercars.net](https://www.supercars.net/blog/1990-bmw-m3-group-2/)). A four-cylinder BMW 318 Compact won the series in 1997 ([results](http://www.dlg.speedfreaks.org/archive/1997/andros.html)).

No published 0 to 100 km/h time was found for a petrol car of this series, so the times above could not be compared with real ones. Springs, dampers and centre of gravity are estimates.

## The Bielsko-Biała track

A lap of 790 m through the old town: round the market square, up Słowackiego and Orkana to the Lutheran church, left round the Pastors' Well, across the gardens, past the church of the Holy Trinity, and back along Piwowarska and Celna. The streets are packed snow, the gardens are mud under what is left of the snow, with a strip of snow where the lap crosses a road.

Real:

- The outlines and places of 188 houses, the streets, the church and the squares. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License. `js/bielsko-map.js` is made from it and stays under that licence.
- The slopes, from the European height model EU-DEM (Copernicus).
- The [Church of the Saviour](https://pl.wikipedia.org/wiki/Ko%C5%9Bci%C3%B3%C5%82_Zbawiciela_w_Bielsku-Bia%C5%82ej): neo-Gothic since the rebuilding of 1881 to 1882 after plans by Heinrich von Ferstel, tower 68 m.
- The [Luther monument](https://pl.wikipedia.org/wiki/Pomnik_Marcina_Lutra_w_Bielsku-Bia%C5%82ej) by Franz Vogl, unveiled on 8 September 1900, the only one in Poland, on the [square](https://pl.wikipedia.org/wiki/Plac_Marcina_Lutra_w_Bielsku-Bia%C5%82ej) it shares with the Pastors' Well. The [market square](https://pl.wikipedia.org/wiki/Rynek_w_Bielsku-Bia%C5%82ej) has arcades on its south-western side.

Changed for racing: the lanes are 3 to 8 m wide in reality and 10 to 11 m here, so the houses beside them stand further back; the slopes are half as steep again; the well stands a few metres further from the road; some courtyards are built over.

Invented: colours, windows, shop signs and roofs of single houses, and the shape of the Pastors' Well, for which no drawing was found. The grip of mud (0.67 at most) follows a [table of friction figures](https://hpwizard.com/tire-friction-coefficient.html) that names no source, so take it as a rough guide.

## The downhill run, Super-Géant

A fantasy: 14.1 km from a start hut at 3,960 m to an arena in the valley, 2,927 m lower, driven once from top to bottom. The computer drivers need 2:57 to 3:01, about 175 mph (281 km/h) on average, with 341 to 352 km/h at the fastest. Its places in order: Le Mur, Grand Schuss, Les Séracs, an ice tunnel (Le Moulin), blue ice (Le Miroir), a cleft with a rock arch (La Brèche), Le Coude, the jump (Le Saut de l'Ange), a ridge (L'Arête), the clouds, a forest, a railway viaduct, Le Grand Virage, the alps, a village, and the last schuss.

- In practice and in qualifying you run alone against the clock, with split times at six places and a ghost of your best run. In a race everybody goes down together. Results are times, not laps.
- No ice car of this kind could do such speeds on its own tyres, so on this track every car carries a kit: downforce that grows with speed, a fin that keeps the tail behind the nose, stiffer springs. It is `KIT` in `js/run.js`; nothing of it touches the other tracks.
- At 300 km/h a slide is over before a hand can move, so here the steering help reads the stick as a share of the grip there is, and it also works for steering wheels, which it does not on the circuits. It can be turned down in the settings. Arrow keys turn the wheel half as fast at 250 km/h.
- The jump is the only place meant to lift the cars: about 0.7 s in the air, with a landing that falls away under them.
- The ground is one function of place (`js/slope.js`). Land is drawn in pieces of 320 m, each around its own origin, because positions kilometres away from zero lose precision on the graphics card.

Real courses for scale: the Lauberhorn, the longest downhill of the World Cup, is about 4.3 km long, and the fastest skier there reached 161.9 km/h in 2013 ([Wikipedia](https://en.wikipedia.org/wiki/Lauberhorn_ski_races)); the Inferno at Mürren is 14.9 km long and drops 2,170 m ([race course](https://www.inferno-muerren.ch/en/facts-and-figures/race-course)). Race pistes are hardened by injecting water, on the Streif down to 20 to 30 cm ([Hahnenkamm](https://hahnenkamm.com/en/news/multiple-injections-for-the-streif/)), which is why the racing line here is a band of blue ice with about 5% less grip than the snow beside it.

## The Jabalia track

A lap of 2.4 km through Jabalia refugee camp in the north of the Gaza Strip, on its real streets as the map knew them on 31 December 2022. Much of the place has been destroyed since ([Al Jazeera, satellite images, 2026](https://www.aljazeera.com/news/2026/9/29/satellite-images-show-gaza-in-ruins-three-years-into-israels-genocidal-war)); the track shows it whole, on an ordinary clear afternoon, with its streets closed for a race. The computer drivers need 83.6 to 84.5 s on slicks and about 97.5 s on studs. About 16,600 spectators stand along the walls, on the roofs and on the balconies (about 10,500 on Low).

Real:

- The streets of the lap, the outlines and places of 687 houses along it and 1,812 further out, the rainwater pond, the school yards, and which streets are asphalt, pavers or unpaved. The one sandy corner of the lap is packed gravel in the game, because sand gave too little grip. They come from OpenStreetMap's history, because houses destroyed later are missing from today's map. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License. `js/jabalia-map.js` is made from it and stays under that licence.
- The lie of the land, from SRTM heights (NASA).
- The kind of place it is: more than 100,000 people on 1.4 km², tents in 1948 that became multi-storey houses ([Wikipedia](https://en.wikipedia.org/wiki/Jabalia_refugee_camp)), a large open market, bakeries, clinics and football teams ([The National](https://thenationalnews.com/mena/palestine-israel/2023/11/01/gazas-jabalia-refugee-camp-where-100000-are-packed-into-a-square-kilometre)).

Changed for racing: some house fronts stand a little further back and a few houses in the way are missing, so that a wall and a pavement fit; the slopes are steeper than they are.

Invented: how many storeys most houses have, their colours, windows and roofs, every shop and sign, the trees and the people. Each corner has houses and blocks in a colour of its own, so that drivers know where they are. Names from the map are left out on purpose, and so are flags, slogans and anything of war.

### The racing line

The dark line on the road comes from the physics. `tools/rubber.mjs` records where each tyre of the five cars runs on a lap and how much energy it scrubs off per metre. `js/rubber.js` then lays down 84 laps a little beside each other, so braking zones, corners and exits turn black and the straights stay grey; the hardest slides leave single marks, and so do standing starts on the grid. On the gravel the same data shows as packed ruts. It is only for the eye: grip is the same as before.

## The neon city, Canal Néon

A fantasy: 2.03 km at night in steady rain through a city that does not exist yet. The lap leaves a boulevard of shops, crosses the river on a bridge, dives down a ramp into its concrete bed, climbs out to a night market, goes down again, and comes back up into narrow streets. The computer drivers need 68 to 69 s on rain tyres, 83.5 s on studs, and 94 to 101 s on slicks, sliding.

- The river is a concrete channel like the one in Los Angeles, whose concrete stretches are 125 to 200 feet wide at the top ([LA County](https://dpw.lacounty.gov/wp/larivermasterplan/design/kit-of-parts/concrete-channel/index-1.htm)); this one is 53 m (174 ft) wide and 6.5 m deep. Its ramps are no steeper than 8.2%, so the cars stay on the ground.
- About 1,700 signs, windows and lamps shine on the street. Their light is added up once, while the track loads, in a map with one point every 2 m; ground, walls, people, spray and rain read their colour from it.
- Puddles lie where the ground is low, and the cars feel them where you see them.
- Every shop, sign, advert and brand is invented.

The makes, drivers, sponsors and the other tracks are invented.
