// Car specifications. Real-world anchors (searched, see README):
//  - V6 silhouettes: tubular chassis, rear-mid 3.0 V6, 340-350 hp, 4WD, 4WS, 6-speed sequential
//    with very short ratios, 950-1080 kg, body no longer than 4 m, 250 studs per tyre, no handbrake
//    (the game adds one by request; see physics.js).
//  - Electric cars (2019-24): two motors, 340 hp, single speed, 1030-1130 kg.
//  - Rear steering runs through a cam: nothing until roughly 90 degrees of steering wheel, then
//    counter-phase. Published sources give no maximum rear angle, so `cam.max` is my estimate.
const D = Math.PI / 180;

const ALL = ['nose', 'tail', 'bonnet', 'wing', 'pod', 'mirrorL', 'mirrorR', 'skirtL', 'skirtR'], BUT = (...a) => ALL.filter((p) => !a.includes(p)); // what can come off, see damage.js

export const CARS = [
  {
    id: 'piolet', name: 'Piolet V6', maker: 'Arvine', number: 7, driver: 'M. Arvine',
    layout: 'Rear-mid 3.0 V6', years: 'Silhouette era',
    blurb: 'The complete ice racer. Screams to 7,900, turns in hard and forgives a late catch.',
    power: 345, mass: 1040, gearsText: '6-speed sequential',
    wheelbase: 2.48, frontWeight: 0.455, cgH: 0.44, track: 1.56, Iz: 1130, Ip: 980, Ir: 330,
    spring: [27000, 31000], damp: [2300, 2500], arb: [7000, 5000],
    lock: 270 * D, front: 36 * D, cam: { dead: 90 * D, max: 15 * D },
    engine: {
      kind: 'v6', idle: 1300, limit: 7900, shiftUp: 7450, shiftDown: 4000, inertia: 0.085, brake: 60,
      torque: [[0, 120], [1500, 210], [3000, 285], [4500, 335], [5800, 355], [6800, 347], [7400, 330], [7900, 296], [8400, 200]],
      ratios: [16.4, 13.3, 10.9, 9.0, 7.55, 6.4], shiftTime: 0.07,
    },
    split: 0.5, lsd: [520, 720], centre: 1100, brake: [1500, 1050],
    shape: 'hatch', parts: ALL, dash: 'analog', pipes: [[0.13, 0.33, -2.03], [-0.13, 0.33, -2.03]],
    paint: { base: '#d3202b', second: '#f6f4ee', third: '#16181d', rim: '#f2f2ee' },
  },
  {
    id: 'etincelle', name: 'Étincelle E', maker: 'Cimes', number: 23, driver: 'C. Vallet',
    layout: 'Twin electric motors', years: 'Electric era',
    blurb: 'Full torque the instant you ask, no gears, and 90 kg more to swing around.',
    power: 340, mass: 1130, gearsText: 'Single speed',
    wheelbase: 2.52, frontWeight: 0.50, cgH: 0.40, track: 1.58, Iz: 1290, Ip: 1080, Ir: 350,
    spring: [31000, 31000], damp: [2600, 2600], arb: [7500, 5500],
    lock: 270 * D, front: 36 * D, cam: { dead: 90 * D, max: 17 * D },
    engine: {
      kind: 'ev', idle: 0, limit: 13000, inertia: 0.012, brake: 0,
      wheelTorque: 3350, watts: 250000, regen: 420, ratios: [9.4], shiftTime: 0,
    },
    split: 0.48, lsd: [420, 520], centre: 0, brake: [1500, 1150],
    shape: 'coupe', parts: BUT('pod'), dash: 'digital',
    paint: { base: '#1f56d8', second: '#f4f7fb', third: '#0f1218', rim: '#1b1d22' },
  },
  {
    id: 'isard', name: 'Isard Turbo', maker: 'Bergeron', number: 41, driver: 'J. Bergeron',
    layout: 'Front 2.0 turbo', years: 'Early nineties',
    blurb: 'Light, boxy and laggy. Keep the boost up through the slide or it bogs.',
    power: 360, mass: 960, gearsText: '6-speed sequential',
    wheelbase: 2.44, frontWeight: 0.55, cgH: 0.46, track: 1.52, Iz: 1080, Ip: 960, Ir: 310,
    spring: [28000, 25000], damp: [2200, 2000], arb: [5500, 6500],
    lock: 270 * D, front: 37 * D, cam: { dead: 80 * D, max: 13 * D },
    engine: {
      kind: 'turbo', idle: 1200, limit: 7300, shiftUp: 6800, shiftDown: 3700, inertia: 0.10, brake: 50,
      torque: [[0, 80], [1500, 130], [3000, 185], [4500, 215], [6000, 205], [7000, 180], [7600, 140]], boostGain: 1.12,
      ratios: [15.6, 12.6, 10.3, 8.5, 7.1, 6.0], shiftTime: 0.09,
    },
    split: 0.46, lsd: [420, 640], centre: 900, brake: [1450, 950],
    shape: 'box', parts: BUT('skirtL', 'skirtR'), dash: 'cluster', pipes: [[-0.52, 0.27, -2.03]],
    paint: { base: '#f3f1ea', second: '#f2b705', third: '#15171b', rim: '#e9b10a' },
  },
  {
    id: 'bouquetin', name: 'Bouquetin Six', maker: 'Queyras', number: 6, driver: 'R. Izoard',
    layout: 'Rear-mid 3.0 straight six', years: '2010s',
    blurb: 'A tall crossover on long springs. Pulls cleanly from low down and stays calm over bumps.',
    power: 345, mass: 1060, gearsText: '6-speed sequential', half: { l: 1.99, w: 0.92 },
    wheelbase: 2.50, frontWeight: 0.46, cgH: 0.47, track: 1.69, Iz: 1160, Ip: 1010, Ir: 360,
    spring: [25500, 29000], damp: [2300, 2500], arb: [7600, 5600],
    lock: 270 * D, front: 36 * D, cam: { dead: 90 * D, max: 15 * D },
    engine: {
      kind: 'six', idle: 1150, limit: 7800, shiftUp: 7350, shiftDown: 3800, inertia: 0.095, brake: 64,
      torque: [[0, 130], [1500, 235], [3000, 312], [4500, 352], [5500, 362], [6500, 350], [7300, 328], [7800, 300], [8300, 200]],
      ratios: [16.2, 13.1, 10.8, 8.95, 7.5, 6.35], shiftTime: 0.07,
    },
    split: 0.5, lsd: [520, 720], centre: 1100, brake: [1500, 1050],
    shape: 'crossover', parts: BUT('pod'), dash: 'halfmoon', pipes: [[-0.375, 0.345, -2.05], [-0.265, 0.345, -2.05]],
    paint: { base: '#0e5a52', second: '#f3efe4', third: '#101317', accent: '#f2691d', rim: '#f1efe8' },
  },
  {
    id: 'gerfaut', name: 'Gerfaut 16S', maker: 'Lauzière', number: 16, driver: 'D. Galibier',
    layout: 'Rear-mid 2.5 four', years: '2000s',
    blurb: 'Light and low, with an open-trumpet four that wakes up at 6,000 and pulls to 9,000. Keep it singing.',
    power: 320, mass: 960, gearsText: '6-speed sequential', half: { l: 1.98, w: 0.90 },
    wheelbase: 2.54, frontWeight: 0.47, cgH: 0.42, track: 1.64, Iz: 1040, Ip: 910, Ir: 305,
    spring: [24500, 27500], damp: [2100, 2250], arb: [6600, 4900],
    lock: 270 * D, front: 36 * D, cam: { dead: 90 * D, max: 15 * D },
    engine: {
      kind: 'four', idle: 1500, limit: 9000, shiftUp: 8500, shiftDown: 4600, inertia: 0.070, brake: 52,
      torque: [[0, 85], [1500, 150], [3000, 205], [4500, 250], [5800, 284], [6900, 294], [7800, 284], [8600, 262], [9000, 244], [9500, 150]],
      ratios: [18.4, 14.9, 12.3, 10.2, 8.55, 7.25], shiftTime: 0.065,
    },
    split: 0.5, lsd: [480, 680], centre: 1050, brake: [1450, 1000],
    shape: 'compact', parts: BUT('pod'), dash: 'stack', pipes: [[-0.33, 0.318, -2.05]],
    paint: { base: '#b9ab52', second: '#b51c1a', third: '#14161a', accent: '#c4201c', rim: '#3b3e44', metal: 0.62, cage: '#c2b35e', suit: '#2a2e37', glove: '#d5d1c6', band: ['#f3efe4', '#b51c1a', '#14161a'] },
  },
];

export const RIVALS = [ // extra liveries for the grid
  { driver: 'T. Névé', number: 12, paint: { base: '#0f8f6b', second: '#f5f5ef', third: '#13161a', rim: '#eeeeea' } },
  { driver: 'S. Cristal', number: 88, paint: { base: '#f2f3f5', second: '#e0356f', third: '#17181c', rim: '#e0356f' } },
  { driver: 'A. Sérac', number: 5, paint: { base: '#1c1e23', second: '#ff7a1a', third: '#f4f4f0', rim: '#ff7a1a' } },
  { driver: 'P. Corniche', number: 31, paint: { base: '#7a2bbf', second: '#f7d23b', third: '#15151b', rim: '#f0f0ee' } },
  { driver: 'L. Moraine', number: 19, paint: { base: '#ffd21f', second: '#1a3fa8', third: '#14161b', rim: '#16181d' } },
  { driver: 'E. Glacier', number: 64, paint: { base: '#2aa7d8', second: '#ffffff', third: '#14202c', rim: '#f2f2f2' } },
];

// slide: studs keep cutting when the tyre is well past its peak, so very little grip is lost sideways
// Slicks are wide: half as wide again in front and twice as wide behind as the narrow slicks the game began with (18.4 cm). out: how far they stand out of the bodywork.
export const WIDE = [{ w: 0.276, out: 0.075 }, { w: 0.368, out: 0.115 }];
export const stance = (spec, slick, back) => (slick ? (spec.half?.w ?? 0.88) + WIDE[back].out - WIDE[back].w / 2 : spec.track / 2); // from the middle of the car to the middle of a wheel
export const TYRE = { r: 0.312, width: 0.165, mu: 0.85, slide: 0.96, peakLong: 0.17, peakLat: 0.21, inertia: 0.95 };
