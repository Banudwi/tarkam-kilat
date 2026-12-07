// TARKAM KILAT 1v1 — every tuning number and colour in one place.
// Canvas is a fixed 960x540 logical area (DESIGN.md §1); the renderer scales
// it to the window with devicePixelRatio (max 2x), so no rule below depends
// on the screen size. Pitch x 24-936, y 122-462; goal mouth y 254-330.

export const VIEW = { width: 960, height: 540 };

export const PITCH = { x: 24, y: 122, width: 912, height: 340 };
export const PITCH_RIGHT = PITCH.x + PITCH.width; // 936
export const PITCH_BOTTOM = PITCH.y + PITCH.height; // 462

/** Goal mouth: the ball's centre must cross the goal line inside this band. */
export const GOAL = { mouthTop: 254, mouthBottom: 330, depth: 20, post: 4 };
export const GOAL_CENTRE_Y = (GOAL.mouthTop + GOAL.mouthBottom) / 2; // 292

export const MATCH_SECONDS = 90;
export const GOLDEN_EVERY = 25; // a golden ball starts every 25 s
export const GOLDEN_DURATION = 10; // and stays live for 10 s
export const GOAL_CELEBRATION = 1.6; // seconds the clock stops after a goal
export const KICKOFF_PAUSE = 0.9; // seconds of kickoff standstill after a reset

export const STEP = 1 / 60; // fixed simulation step

export const PLAYER = {
  height: 44, // total, hair to boots (DESIGN.md §13)
  radius: 14, // collision circle
  speed: 235, // px/s jogging
  sprintSpeed: 345, // px/s on Shift, drains stamina
  staminaMax: 100,
  staminaDrain: 34, // per second of sprinting
  staminaRegen: 20, // per second while not sprinting
  staminaExhaustedAt: 12, // below this, no sprint until it recovers past 30
  staminaRecoverAt: 30,
};

export const KICK = {
  range: 28, // ball must be within this many px to kick
  cooldown: 0.35, // seconds between kicks
  minPower: 380, // px/s, a tap
  maxPower: 720, // px/s, a full hold
  chargeTime: 0.85, // seconds of holding to reach full power
  riseAt: 520, // power above this lifts the ball (z-axis shot)
};

export const BALL = {
  radius: 6,
  friction: 0.55, // exponential damping per second (velocity *= e^-friction*dt)
  stopSpeed: 8,
  maxTrail: 10,
};

export const AI = {
  baseSpeed: 205, // chases a little slower than the player jogs
  speedPerConcededGoal: 14, // the AI gets faster every time you score
  maxSpeed: 330,
  shootRange: 220, // starts a shot inside this distance to your goal
  dribbleTouch: 0.45, // seconds between AI dribble touches
};

/** Confetti / crowd budgets: cheap on purpose (DESIGN.md §13, max 150). */
export const FX = { confettiMax: 150, crowdWaveSeconds: 2.4, netShakeSeconds: 0.9 };

export const TEAMS = {
  home: { key: 'home', name: 'GARUDA', full: 'Garuda Muda', number: 10, shirt: '#e03131', shorts: '#ffffff', socks: '#e03131', trim: '#ffffff' },
  away: { key: 'away', name: 'MACAN', full: 'Macan Jalanan', number: 9, shirt: '#1971c2', shorts: '#14161f', socks: '#1971c2', trim: '#ffffff' },
};

export const PALETTE = {
  night: '#0b1026',
  stand: '#141a33',
  standDark: '#0e1330',
  grassA: '#2f9e44',
  grassB: '#34b356',
  line: '#f8f9fa',
  gold: '#ffd43b',
  goldDark: '#f08c00',
  flood: '#ffe9a8',
  text: '#ffffff',
  muted: '#c3d0e8',
  panel: 'rgba(8, 12, 30, 0.82)',
  panelEdge: 'rgba(255, 212, 59, 0.55)',
  homeChip: '#e03131',
  awayChip: '#1971c2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** localStorage key for the best result (this browser only). */
export const BEST_KEY = 'tarkam-kilat.best.v1';

/** Touch targets: the on-screen kick button is 76 px, HUD buttons 40 px. */
export const TOUCH = { kickButton: 76, hudButton: 40, minTarget: 24 };

/** Staged screenshot scenes (?shot=play|golden|end) and their seeds. */
export const SHOTS = ['play', 'golden', 'end'];
