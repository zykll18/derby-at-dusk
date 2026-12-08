// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The pitch is drawn with mowing stripes, white lines and nets; players are numbered
// shirt circles, the controlled one ringed in gold; the HUD carries the scoreboard and clock.

import { FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HUD = { height: 72 };
const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function plainText(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(`p${size}`)) fonts.set(`p${size}`, `${size}px ${FONT}`);
    context.font = fonts.get(`p${size}`);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawGoals() {
    const cy = (PITCH.top + PITCH.bottom) / 2;
    for (const side of [-1, 1]) {
      const gx = side < 0 ? PITCH.left : PITCH.right;
      const netX = side < 0 ? gx - GOAL.depth : gx;
      // Net box behind the line.
      context.fillStyle = 'rgba(255,255,255,0.08)';
      context.fillRect(netX, cy - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const y = cy - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 4;
        context.beginPath();
        context.moveTo(netX, y);
        context.lineTo(netX + GOAL.depth, y);
        context.stroke();
      }
      for (let i = 0; i <= 2; i += 1) {
        const x = netX + (i * GOAL.depth) / 2;
        context.beginPath();
        context.moveTo(x, cy - GOAL.halfHeight);
        context.lineTo(x, cy + GOAL.halfHeight);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = '#ffffff';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(gx, cy - GOAL.halfHeight);
      context.lineTo(gx, cy + GOAL.halfHeight);
      context.stroke();
      context.fillStyle = '#ffffff';
      circle(gx, cy - GOAL.halfHeight, 5, '#ffffff');
      circle(gx, cy + GOAL.halfHeight, 5, '#ffffff');
    }
  }

  function drawPitch() {
    const w = PITCH.right - PITCH.left;
    const h = PITCH.bottom - PITCH.top;
    // Mowing stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.left + (i * w) / stripes, PITCH.top, w / stripes + 1, h);
    }
    // Touchlines, halfway line, centre circle and spot.
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.left, PITCH.top, w, h);
    const cx = (PITCH.left + PITCH.right) / 2;
    const cy = (PITCH.top + PITCH.bottom) / 2;
    context.beginPath();
    context.moveTo(cx, PITCH.top);
    context.lineTo(cx, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc(cx, cy, 74, 0, Math.PI * 2);
    context.stroke();
    circle(cx, cy, 5, PALETTE.line);
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [-1, 1]) {
      const bx = side < 0 ? PITCH.left : PITCH.right - 150;
      context.strokeRect(bx, cy - 130, 150, 260);
      const gx = side < 0 ? PITCH.left : PITCH.right - 62;
      context.strokeRect(gx, cy - 62, 62, 124);
      // Penalty spot.
      circle(side < 0 ? PITCH.left + 104 : PITCH.right - 104, cy, 4, PALETTE.line);
    }
    // Corner arcs.
    context.lineWidth = 2;
    for (const [cx2, cy2, a0] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx2, cy2, 18, a0, a0 + Math.PI / 2);
      context.stroke();
    }
    drawGoals();
  }

  function drawPlayers(state) {
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.28)';
      context.beginPath();
      context.ellipse(p.x + 3, p.y + 11, 14, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Shirt.
      circle(p.x, p.y, 15, team.colour);
      context.strokeStyle = team.dark;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, 15, 0, Math.PI * 2);
      context.stroke();
      // Facing tick.
      context.strokeStyle = team.dark;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + p.fx * 17, p.y + p.fy * 17);
      context.stroke();
      // Number.
      text(String(p.number), p.x, p.y + 5, 15, p.team === 'home' ? '#3a2c00' : '#04231f', 'center');
      // The controlled player wears a gold ring and a YOU tag.
      if (state.controlled === p) {
        context.strokeStyle = PALETTE.ring;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, 21, 0, Math.PI * 2);
        context.stroke();
        text('YOU', p.x, p.y - 28, 13, PALETTE.ring, 'center');
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    context.fillStyle = PALETTE.ballShadow;
    context.beginPath();
    context.ellipse(b.x + 2, b.y + 7, 9, 3.5, 0, 0, Math.PI * 2);
    context.fill();
    circle(b.x, b.y, 9, PALETTE.ball);
    context.strokeStyle = '#9a9a8e';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(b.x, b.y, 9, 0, Math.PI * 2);
    context.stroke();
    circle(b.x - 2, b.y - 2, 3, '#2b2b26');
  }

  function clockText(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, HUD.height);
    context.fillStyle = PALETTE.hudEdge;
    context.fillRect(0, HUD.height - 3, FIELD.width, 3);
    // Title, left.
    plainText('DERBY AT DUSK', 24, 30, 20, PALETTE.muted, 'left');
    plainText('5-a-side · first to the whistle', 24, 56, 14, PALETTE.muted, 'left');
    // Scoreboard, centre.
    const cx = FIELD.width / 2;
    text('AMBER', cx - 118, 34, 24, TEAMS.home.colour, 'right');
    text(`${state.score.home}`, cx - 58, 40, 34, PALETTE.text, 'center');
    text('–', cx, 40, 30, PALETTE.muted, 'center');
    text(`${state.score.away}`, cx + 58, 40, 34, PALETTE.text, 'center');
    text('TEAL', cx + 118, 34, 24, TEAMS.away.colour, 'left');
    // Clock, right.
    const clock = state.phase === 'over' ? 'FULL TIME' : clockText(state.clock);
    text(clock, FIELD.width - 24, 40, 32, state.phase === 'over' ? PALETTE.gold : PALETTE.text, 'right');
    plainText(state.phase === 'goal' ? 'GOAL' : state.phase === 'kickoff' ? 'KICK-OFF' : '2:00 MATCH', FIELD.width - 24, 62, 13, PALETTE.muted, 'right');
  }

  function drawGoalBanner(state) {
    const scorer = state.lastGoal === 'home' ? TEAMS.home : TEAMS.away;
    context.fillStyle = 'rgba(6,20,12,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('GOAL!', FIELD.width / 2, 330, 92, PALETTE.gold, 'center');
    plainText(`${scorer.name} find the net — ${state.score.home}–${state.score.away}`, FIELD.width / 2, 384, 26, PALETTE.text, 'center');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 82, 46, accent || PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plainText(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Five-a-side under the lights. Two minutes, one winner.',
    'Move with WASD or arrows — or click where to run.',
    'Space / J pass · Shift / K shoot · P pause · M mute',
    '',
  ];

  /** Paint one frame: the pitch, the players and ball, then the HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawPitch();
    drawPlayers(state);
    drawBall(state);
    drawHud(state);
    if (state.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = best === null ? '' : `Best result: Amber ${best.home}–${best.away} Teal`;
      drawPanel('DERBY AT DUSK', TITLE_LINES, 'Press Space or click to kick off', PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const won = state.score.home > state.score.away;
      const drawn = state.score.home === state.score.away;
      const result = won ? 'Amber win the derby!' : drawn ? 'Honours even.' : 'Teal take the derby.';
      drawPanel('FULL TIME', [
        `Amber ${state.score.home} – ${state.score.away} Teal`,
        result,
        best === null ? '' : `Best result: Amber ${best.home}–${best.away} Teal`,
      ], 'Press Space or R to play again', won ? PALETTE.gold : PALETTE.text);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, clockText };
}
