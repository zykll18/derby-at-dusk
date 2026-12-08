// The game's rules and state, with no drawing and no browser in it: two teams of five, the
// ball, passing and shooting, tackles, the goalkeeper, goals, kick-offs and the match clock.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, announcements) without the world knowing about screens or sound. The only
// randomness comes from the seeded generator passed in, so a seed replays the same match.

import { AI, BALL, FORMATION, GOAL, GOAL_PAUSE, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_KICK = 1;
export const EVENT_GOAL_HOME = 2;
export const EVENT_GOAL_AWAY = 4;
export const EVENT_OVER = 8;
export const EVENT_SAVE = 16;
export const EVENT_TACKLE = 32;

const CENTRE = { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };
const GOAL_CY = CENTRE.y;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function createWorld(random) {
  const players = [];
  for (const team of ['home', 'away']) {
    for (let role = 0; role < 5; role += 1) {
      players.push({
        team, role, number: role + 1,
        x: 0, y: 0, vx: 0, vy: 0,
        fx: team === 'home' ? 1 : -1, fy: 0, // facing: home attacks right, away attacks left
        kickCooldown: 0, shield: 0, holdTime: 0, tackleTimer: 0,
        tx: 0, ty: 0, // AI move target
      });
    }
  }
  const ball = { x: CENTRE.x, y: CENTRE.y, vx: 0, vy: 0, shot: false, lastTouch: null };
  const state = {
    players, ball,
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS, // seconds left; only runs while the ball is in play
    phase: 'kickoff', // kickoff | play | goal | over
    goalTimer: 0,
    lastGoal: null, // 'home' | 'away' | null
    carrier: null, // the player carrying the ball, or null while it is loose
    controlled: null, // the home player the user steers
    elapsed: 0,
  };

  /** Formation spot for a player, shifted toward the ball so the team stays compact. */
  function formationSpot(p) {
    const spot = FORMATION[p.role];
    const ownGoalX = p.team === 'home' ? PITCH.left : PITCH.right;
    const dir = p.team === 'home' ? 1 : -1;
    const x = ownGoalX + dir * spot.x * (PITCH.right - PITCH.left);
    const y = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
    const shiftX = (ball.x - CENTRE.x) * 0.22;
    const shiftY = (ball.y - CENTRE.y) * 0.18;
    return { x: clamp(x + shiftX, PITCH.left + 20, PITCH.right - 20), y: clamp(y + shiftY, PITCH.top + 24, PITCH.bottom - 24) };
  }

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      const spot = formationSpot(p);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0; p.vy = 0;
      p.kickCooldown = 0; p.shield = 0; p.holdTime = 0; p.tackleTimer = 0;
      p.fx = p.team === 'home' ? 1 : -1; p.fy = 0;
    }
    // The kick-off taker stands over the ball at the centre spot.
    const taker = players.find((p) => p.team === kickoffTeam && p.role === 3);
    taker.x = CENTRE.x - (kickoffTeam === 'home' ? 26 : -26);
    taker.y = CENTRE.y;
    ball.x = CENTRE.x; ball.y = CENTRE.y; ball.vx = 0; ball.vy = 0; ball.shot = false;
    state.carrier = taker;
    ball.lastTouch = taker;
    state.controlled = taker.team === 'home' ? taker : nearestHomeOutfielder();
  }

  function nearestHomeOutfielder() {
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      if (p.team !== 'home' || p.role === 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestDist) { bestDist = d; best = p; }
    }
    return best;
  }

  function reset(kickoffTeam = 'home') {
    state.score.home = 0;
    state.score.away = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'kickoff';
    state.goalTimer = 0;
    state.lastGoal = null;
    state.elapsed = 0;
    resetPositions(kickoffTeam);
  }

  function goalFor(team) {
    return team === 'home' ? { x: PITCH.right, dir: 1 } : { x: PITCH.left, dir: -1 };
  }

  /** Kick the ball from `p` toward (tx, ty) at `speed`. */
  function kickBall(p, tx, ty, speed, isShot) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.shot = isShot;
    ball.lastTouch = p;
    state.carrier = null;
    p.kickCooldown = PLAYER.kickCooldown;
    p.holdTime = 0;
    return EVENT_KICK;
  }

  /** The best pass target for `p`: a teammate ahead of the ball, biased by `steer`. */
  function passTarget(p, steer) {
    const attackDir = p.team === 'home' ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (const q of players) {
      if (q.team !== p.team || q === p) continue;
      const dx = q.x - ball.x;
      const dy = q.y - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 40) continue;
      const forward = (dx / d) * attackDir;
      const align = steer ? (dx / d) * steer.x + (dy / d) * steer.y : 0;
      const score = forward * 1.4 + align * 1.2 - d / 900 + (q.role === 0 ? -0.6 : 0);
      if (score > bestScore) { bestScore = score; best = q; }
    }
    return best;
  }

  function tryPass(p, steer) {
    const target = passTarget(p, steer);
    if (target === null) return 0;
    const lead = 0.25;
    return kickBall(p, target.x + target.vx * lead, target.y + target.vy * lead, BALL.passSpeed, false);
  }

  function tryShoot(p) {
    const goal = goalFor(p.team);
    const spread = (random() - 0.5) * 84;
    return kickBall(p, goal.x, GOAL_CY + spread, BALL.shootSpeed, true);
  }

  /** Steer a player toward (tx, ty) at up to `speed`, with acceleration. */
  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const wantX = d > 4 ? (dx / d) * speed : 0;
    const wantY = d > 4 ? (dy / d) * speed : 0;
    const ax = clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    const ay = clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.vx += ax;
    p.vy += ay;
    if (Math.hypot(p.vx, p.vy) > 12) {
      const m = Math.hypot(p.vx, p.vy);
      p.fx = p.vx / m;
      p.fy = p.vy / m;
    }
  }

  function movePlayer(p, dt) {
    p.x = clamp(p.x + p.vx * dt, PITCH.left + 10, PITCH.right - 10);
    p.y = clamp(p.y + p.vy * dt, PITCH.top + 10, PITCH.bottom - 10);
    if (p.kickCooldown > 0) p.kickCooldown -= dt;
    if (p.shield > 0) p.shield -= dt;
  }

  /** The goalkeeper: hold the line, track the ball, dive at shots. */
  function keeperAI(p, dt) {
    const ownGoalX = p.team === 'home' ? PITCH.left : PITCH.right;
    const dir = p.team === 'home' ? 1 : -1;
    const lineX = ownGoalX + dir * AI.keeperLine;
    let tx = lineX;
    let ty = clamp(ball.y, GOAL_CY - 70, GOAL_CY + 70);
    let speed = PLAYER.speed * 0.7;
    const closing = ball.shot && ball.lastTouch && ball.lastTouch.team !== p.team
      && Math.sign(ball.vx) === dir && Math.abs(ball.x - ownGoalX) < 300;
    if (closing) {
      // Dive at where the ball will cross the line.
      const t = Math.abs((ownGoalX - ball.x) / (ball.vx || 1));
      ty = clamp(ball.y + ball.vy * t, GOAL_CY - GOAL.halfHeight - 10, GOAL_CY + GOAL.halfHeight + 10);
      tx = ownGoalX + dir * 14;
      speed = AI.keeperDive;
    }
    moveToward(p, tx, ty, speed, dt);
  }

  function outfieldAI(p, dt) {
    const attackDir = p.team === 'home' ? 1 : -1;
    // The nearest outfielder to a loose ball chases it; the rest hold shape.
    let nearest = null;
    let nearestDist = Infinity;
    for (const q of players) {
      if (q.team !== p.team || q.role === 0) continue;
      const d = dist(q.x, q.y, ball.x, ball.y);
      if (d < nearestDist) { nearestDist = d; nearest = q; }
    }
    const isChaser = nearest === p && state.carrier === null;
    if (isChaser) {
      const lead = AI.chaseLead;
      moveToward(p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, PLAYER.speed, dt);
      return;
    }
    if (state.carrier === p) {
      // Dribble upfield, then pass or shoot.
      p.holdTime += dt;
      const goal = goalFor(p.team);
      const goalDist = Math.abs(goal.x - p.x);
      if (p.role === 0) {
        // A keeper with the ball punts it to a defender.
        if (p.holdTime > 0.5) return;
      } else if (goalDist < 300 && p.holdTime > 0.25) {
        return; // the caller kicks (shoot) via events below
      } else if (p.holdTime > AI.holdTime) {
        return; // the caller kicks (pass) via events below
      }
      moveToward(p, p.x + attackDir * 200, p.y + (random() - 0.5) * 60, PLAYER.speed * 0.85, dt);
      return;
    }
    const spot = formationSpot(p);
    moveToward(p, spot.x, spot.y, PLAYER.speed * 0.75, dt);
  }

  /** AI kicks: called after movement, only for the AI-controlled carrier. */
  function aiKick(p) {
    if (state.carrier !== p || p.kickCooldown > 0) return 0;
    const goal = goalFor(p.team);
    const goalDist = Math.abs(goal.x - p.x);
    if (p.role === 0) {
      if (p.holdTime > 0.5) return tryPass(p, null);
      return 0;
    }
    if (goalDist < 300 && p.holdTime > 0.25) return tryShoot(p);
    if (p.holdTime > AI.holdTime) return tryPass(p, null);
    return 0;
  }

  function stepBall(dt) {
    let events = 0;
    if (state.carrier !== null) {
      // The ball rides at the carrier's feet, just ahead of them.
      const c = state.carrier;
      const ox = c.fx * (PLAYER.radius + BALL.radius - 2);
      const oy = c.fy * (PLAYER.radius + BALL.radius - 2);
      ball.x = c.x + ox;
      ball.y = c.y + oy;
      ball.vx = c.vx;
      ball.vy = c.vy;
      return events;
    }
    const damp = Math.pow(BALL.damping, dt);
    ball.vx *= damp;
    ball.vy *= damp;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // Top and bottom touchlines: bounce.
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.7;
      ball.shot = false;
    } else if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.7;
      ball.shot = false;
    }
    // End lines: a goal inside the mouth, a bounce outside it.
    const inMouth = Math.abs(ball.y - GOAL_CY) <= GOAL.halfHeight;
    if (ball.x < PITCH.left + BALL.radius) {
      if (inMouth && ball.vx < 0) {
        state.score.away += 1;
        state.lastGoal = 'away';
        state.phase = 'goal';
        state.goalTimer = GOAL_PAUSE;
        return EVENT_GOAL_AWAY;
      }
      ball.x = PITCH.left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.7;
      ball.shot = false;
    } else if (ball.x > PITCH.right - BALL.radius) {
      if (inMouth && ball.vx > 0) {
        state.score.home += 1;
        state.lastGoal = 'home';
        state.phase = 'goal';
        state.goalTimer = GOAL_PAUSE;
        return EVENT_GOAL_HOME;
      }
      ball.x = PITCH.right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.7;
      ball.shot = false;
    }
    return events;
  }

  /** A free ball within reach of a player is controlled; a tackle steals a carried ball. */
  function stepControl() {
    let events = 0;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (state.carrier !== null) {
      const c = state.carrier;
      // An opponent close to the carrier for long enough wins the ball.
      for (const p of players) {
        if (p.team === c.team || p.kickCooldown > 0) continue;
        if (dist(p.x, p.y, c.x, c.y) < 24 && c.shield <= 0) {
          p.tackleTimer += STEP;
          if (p.tackleTimer >= 0.4) {
            p.tackleTimer = 0;
            state.carrier = p;
            p.shield = 0.7;
            p.holdTime = 0;
            ball.lastTouch = p;
            events |= EVENT_TACKLE;
            if (p.team === 'home') state.controlled = p.role === 0 ? nearestHomeOutfielder() : p;
            break;
          }
        } else {
          p.tackleTimer = 0;
        }
      }
      return events;
    }
    if (ballSpeed > 420) return events;
    for (const p of players) {
      if (p.kickCooldown > 0) continue;
      if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.controlRange) {
        const wasShot = ball.shot;
        state.carrier = p;
        p.shield = 0.5;
        p.holdTime = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.shot = false;
        ball.lastTouch = p;
        if (wasShot && p.role === 0) events |= EVENT_SAVE;
        if (p.team === 'home' && p.role !== 0) state.controlled = p;
        break;
      }
    }
    return events;
  }

  function updateControlled() {
    if (state.carrier !== null && state.carrier.team === 'home' && state.carrier.role !== 0) {
      state.controlled = state.carrier;
      return;
    }
    if (state.carrier !== null) {
      state.controlled = nearestHomeOutfielder();
      return;
    }
    // Loose ball: control the nearest home outfielder, with a little stickiness.
    const nearest = nearestHomeOutfielder();
    if (state.controlled === null) { state.controlled = nearest; return; }
    const cur = dist(state.controlled.x, state.controlled.y, ball.x, ball.y);
    const next = dist(nearest.x, nearest.y, ball.x, ball.y);
    if (next < cur - 14) state.controlled = nearest;
  }

  /**
   * One fixed step. `control` is the user's input for this step:
   * { steer: {x, y}, pass: bool, shoot: bool }. Returns event flags.
   */
  function step(dt, control) {
    let events = 0;
    state.elapsed += dt;
    if (state.phase === 'over') return events;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        resetPositions(state.lastGoal === 'home' ? 'away' : 'home');
        state.phase = 'play';
      }
      return events;
    }
    if (state.phase === 'kickoff') state.phase = 'play';
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_OVER;
    }

    updateControlled();

    // Move every player.
    for (const p of players) {
      if (p.team === 'home' && p === state.controlled && state.carrier !== p) {
        moveToward(p, p.x + control.steer.x * 100, p.y + control.steer.y * 100, PLAYER.speed, dt);
      } else if (p.team === 'home' && p === state.controlled && state.carrier === p) {
        // The carrier dribbles a touch slower so defenders can catch up.
        moveToward(p, p.x + control.steer.x * 100, p.y + control.steer.y * 100, PLAYER.speed * 0.92, dt);
      } else if (p.role === 0) {
        keeperAI(p, dt);
      } else {
        outfieldAI(p, dt);
      }
      movePlayer(p, dt);
    }

    // The controlled carrier's kick.
    if (state.carrier !== null && state.carrier.team === 'home' && state.carrier === state.controlled) {
      if (control.shoot) events |= tryShoot(state.carrier);
      else if (control.pass) events |= tryPass(state.carrier, control.steer);
    }
    // AI carriers kick.
    for (const p of players) {
      if (state.carrier === p && !(p.team === 'home' && p === state.controlled)) {
        events |= aiKick(p);
      }
    }

    events |= stepBall(dt);
    events |= stepControl();
    return events;
  }

  reset('home');
  return { state, reset, step, players };
}
