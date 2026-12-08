// The screenshot scenes behind ?shot=cover|attack|goal|fulltime. Each one stages a real
// game state through the world's own reset/positioning and paints it with the real renderer,
// so the frame is what the game really looks like at that moment; the same seed always
// gives the same frame. The cover is the kick-off; attack, goal and full-time are staged
// from the world's own state (positions, score, clock, phase) — no step runs after staging.

import { GOAL, PITCH } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const CENTRE = { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };

function place(state, team, role, x, y) {
  const p = state.players.find((q) => q.team === team && q.role === role);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.fx = team === 'home' ? 1 : -1;
  p.fy = 0;
  return p;
}

function carry(state, player) {
  state.carrier = player;
  const ox = player.fx * 24;
  state.ball.x = player.x + ox;
  state.ball.y = player.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.shot = false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * result to show. Any other name is the cover.
 */
export function stageShot(name, world) {
  const state = world.state;
  const best = { home: 2, away: 1 };
  if (name === 'attack') {
    world.reset('home');
    state.score.home = 1;
    state.score.away = 0;
    state.clock = 78;
    state.phase = 'play';
    place(state, 'home', 0, PITCH.left + 46, CENTRE.y);
    place(state, 'home', 1, 560, 250);
    place(state, 'home', 2, 620, 540);
    place(state, 'home', 3, 980, 300);
    const striker = place(state, 'home', 4, 1030, 392);
    place(state, 'away', 0, PITCH.right - 40, 392);
    place(state, 'away', 1, 1080, 300);
    place(state, 'away', 2, 1090, 500);
    place(state, 'away', 3, 900, 260);
    place(state, 'away', 4, 880, 540);
    carry(state, striker);
    state.controlled = striker;
    return { screen: SCREEN_PLAY, best };
  }
  if (name === 'goal') {
    world.reset('home');
    state.score.home = 2;
    state.score.away = 0;
    state.clock = 52;
    state.phase = 'goal';
    state.goalTimer = 1.4;
    state.lastGoal = 'home';
    place(state, 'home', 0, PITCH.left + 46, CENTRE.y);
    place(state, 'home', 1, 700, 260);
    place(state, 'home', 2, 760, 540);
    place(state, 'home', 3, 1050, 300);
    const scorer = place(state, 'home', 4, 1150, 392);
    place(state, 'away', 0, PITCH.right - 30, CENTRE.y + 60);
    place(state, 'away', 1, 1120, 300);
    place(state, 'away', 2, 1130, 500);
    place(state, 'away', 3, 940, 280);
    place(state, 'away', 4, 920, 520);
    state.carrier = null;
    state.ball.x = PITCH.right - 8;
    state.ball.y = CENTRE.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.controlled = scorer;
    return { screen: SCREEN_PLAY, best };
  }
  if (name === 'fulltime') {
    world.reset('home');
    state.score.home = 2;
    state.score.away = 1;
    state.clock = 0;
    state.phase = 'over';
    place(state, 'home', 0, PITCH.left + 46, CENTRE.y);
    place(state, 'home', 1, 420, 250);
    place(state, 'home', 2, 480, 540);
    place(state, 'home', 3, 800, 320);
    place(state, 'home', 4, 900, 440);
    place(state, 'away', 0, PITCH.right - 46, CENTRE.y);
    place(state, 'away', 1, 900, 260);
    place(state, 'away', 2, 860, 540);
    place(state, 'away', 3, 640, 300);
    place(state, 'away', 4, 600, 500);
    state.carrier = null;
    state.ball.x = 700;
    state.ball.y = 300;
    state.ball.vx = 0;
    state.ball.vy = 0;
    return { screen: SCREEN_OVER, best };
  }
  // cover: the kick-off, both teams in formation, 0–0, 2:00 on the clock.
  world.reset('home');
  state.phase = 'play';
  return { screen: SCREEN_TITLE, best };
}
