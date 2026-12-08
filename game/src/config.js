// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Derby at Dusk: a 5-a-side arcade match, Amber FC (you, attacking right) vs Teal Rovers.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, inside the HUD bar and the touchline margin. */
export const PITCH = { left: 48, top: 96, right: 1232, bottom: 688 };

/** Goal mouths: the gap in each end line the ball must cross to score. */
export const GOAL = { halfHeight: 82, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of playing time; the clock pauses for goal celebrations. */
export const MATCH_SECONDS = 120;

/** Seconds the goal banner holds the game after a goal, before the next kick-off. */
export const GOAL_PAUSE = 2.6;

export const PLAYER = {
  radius: 15,
  speed: 235,
  /** How fast a player accelerates toward its target speed (per second). */
  accel: 1500,
  /** Seconds after kicking before the same player may kick again. */
  kickCooldown: 0.45,
  /** How close the ball must be for a player to control or kick it. */
  controlRange: 30,
};

export const BALL = {
  radius: 9,
  /** Velocity kept per second while rolling (friction). */
  damping: 0.62,
  /** A dribble nudge keeps the ball glued to the carrier's feet. */
  dribbleSpeed: 260,
  passSpeed: 520,
  shootSpeed: 780,
  /** Shots lose a little pace so the keeper has a chance. */
  shootDamping: 0.55,
};

export const AI = {
  /** How far ahead, in seconds, a chaser predicts the ball's position. */
  chaseLead: 0.35,
  /** The keeper stays this far off its line, at most. */
  keeperLine: 46,
  /** Keeper dive speed when a shot is coming in. */
  keeperDive: 330,
  /** Outfield opponents kick the ball upfield after this long on it. */
  holdTime: 0.55,
  /** Jitter added to AI target positions, in pixels. */
  jitter: 26,
};

/** Formation spots, as fractions of the pitch (x from the team's own goal, y across). */
export const FORMATION = [
  { x: 0.06, y: 0.5 }, // goalkeeper
  { x: 0.3, y: 0.24 }, // defender
  { x: 0.3, y: 0.76 }, // defender
  { x: 0.58, y: 0.3 }, // forward
  { x: 0.58, y: 0.7 }, // forward
];

export const TEAMS = {
  home: { key: 'home', name: 'AMBER', short: 'AMB', colour: '#f2b705', dark: '#a67c00', kit: '#f2b705' },
  away: { key: 'away', name: 'TEAL', short: 'TEA', colour: '#19b8a6', dark: '#0b6e63', kit: '#19b8a6' },
};

export const PALETTE = {
  backdrop: '#0d1f16',
  pitchA: '#2f8f4e',
  pitchB: '#2a8146',
  line: 'rgba(255,255,255,0.85)',
  lineSoft: 'rgba(255,255,255,0.35)',
  hud: '#12291b',
  hudEdge: '#1e4a30',
  text: '#f4f7f2',
  muted: '#b9c9bd',
  gold: '#f2c94c',
  panel: '#14261b',
  panelEdge: '#2c5a3c',
  ball: '#f8f8f2',
  ballShadow: 'rgba(0,0,0,0.3)',
  ring: '#ffd94d',
  net: 'rgba(255,255,255,0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest winning margin) is kept between visits (this browser only). */
export const BEST_KEY = 'derby-at-dusk.best';
