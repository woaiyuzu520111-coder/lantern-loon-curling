// Lantern & Loon Curling Club — shared rink geometry and team colours.
// World units are metres. x runs from the delivery hack (left) to the far
// house (right); y runs across the sheet, 0 on the centre line.

export const RINK = {
  length: 42,
  halfWidth: 2.375,
  hackX: 2,
  nearHogX: 8.4,
  farHogX: 31.6,
  teeX: 38,
  backLineX: 40.2,
  houseRadius: 1.83,
  stoneRadius: 0.145,
};

export const TEAMS = [
  { id: 0, name: 'Ember', handle: '#e4572e', dark: '#9c3418', light: '#ffb59d' },
  { id: 1, name: 'Frost', handle: '#2e6fe4', dark: '#1b4390', light: '#a9c8ff' },
];

export const STONES_PER_END = 8;

export const DIFFICULTIES = {
  club: { label: 'Club night', aimError: 0.014, powerError: 0.045, sweepSkill: 0.4 },
  league: { label: 'League', aimError: 0.008, powerError: 0.024, sweepSkill: 0.7 },
  skip: { label: 'The Skip', aimError: 0.004, powerError: 0.014, sweepSkill: 0.95 },
};

// Deterministic pebble speckle so the ice looks the same every load.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
