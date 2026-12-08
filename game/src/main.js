// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=cover|attack|goal|fulltime (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// window.__debug exposes the live state for automated play-testing.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_OVER, EVENT_SAVE, EVENT_TACKLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (parsed && Number.isInteger(parsed.home) && Number.isInteger(parsed.away)) return parsed;
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
  return null;
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // See readBest.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) {
      const muted = audio.toggleMute();
      status.textContent = muted ? 'Muted.' : 'Sound on.';
    }
  });

  // Screen readers (and anyone watching the page's text) hear the screen changes and goals.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset('home');
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick-off. Amber versus Teal, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(true);
    const s = world.state.score;
    if (best === null || s.home - s.away > best.home - best.away
      || (s.home - s.away === best.home - best.away && s.home > best.home)) {
      best = { home: s.home, away: s.away };
      saveBest(best);
    }
    announce(`Full time. Amber ${s.home}, Teal ${s.away}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const controlled = world.state.controlled;
    const control = {
      steer: controlled ? input.steer(controlled.x, controlled.y) : { x: 0, y: 0 },
      pass: Boolean(actions & ACTION_PASS),
      shoot: Boolean(actions & ACTION_SHOOT),
    };
    const events = world.step(STEP, control);
    if (events & EVENT_KICK) audio.kick(world.state.ball.shot ? 1 : 0.6);
    if (events & EVENT_SAVE) audio.kick(0.4);
    if (events & EVENT_TACKLE) audio.kick(0.3);
    if (events & EVENT_GOAL_HOME) {
      audio.goal();
      announce(`Goal! Amber score — ${world.state.score.home}–${world.state.score.away}.`);
    } else if (events & EVENT_GOAL_AWAY) {
      audio.conceded();
      announce(`Goal for Teal — ${world.state.score.home}–${world.state.score.away}.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Take the frame's one-shot presses once: screen transitions consume them, and the
    // pass/shoot bits ride into the first simulation step only.
    let actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        actions = 0;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Live state for automated play-testing (harmless in normal play).
  window.__debug = {
    state: world.state,
    get screen() { return screen; },
    start() { if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame(); },
  };

  announce('Derby at Dusk. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
