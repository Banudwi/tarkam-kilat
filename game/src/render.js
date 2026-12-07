// The renderer: the night stadium is painted ONCE to an offscreen canvas
// at load (grass stripes, pitch lines, stands, floodlights, ad boards,
// vignette) and blitted every frame; only the moving things are redrawn —
// the two players, the ball, the crowd wave, the shaking nets, the confetti
// and the HUD. No shadowBlur in the loop (shadows are cheap ellipses),
// gradients live only in the prerendered layer, so the frame stays at 60 FPS.

import { FONT, GOAL, GOAL_CENTRE_Y, PALETTE, PITCH, PITCH_BOTTOM, PITCH_RIGHT } from './config.js';
import { drawPlayer, drawPlayerShadow } from './players.js';
import { drawBanner, drawChargeBar, drawScoreboard } from './hud.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

const CROWD_COLOURS = ['#ff8787', '#74c0fc', '#ffd43b', '#69db7c', '#e599f7', '#ffa94d', '#ffffff', '#63e6be'];
const BALL_RADIUS = 6;

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const random = createRandom(seed || 7);
  const W = 960;
  const H = 540;

  // --- prerendered stadium ---------------------------------------------------
  const stadium = document.createElement('canvas');
  stadium.width = W;
  stadium.height = H;
  paintStadium(stadium.getContext('2d'), random);

  // Crowd dots, precomputed once: {x, y, color, phase} in both stands.
  const crowd = [];
  for (let i = 0; i < 520; i += 1) {
    const top = i < 260;
    crowd.push({
      x: 30 + random() * 900,
      y: top ? 62 + random() * 38 : 486 + random() * 38,
      color: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)],
      phase: random() * Math.PI * 2,
    });
  }

  function paintStadium(g) {
    // Night sky.
    g.fillStyle = PALETTE.night;
    g.fillRect(0, 0, W, H);
    // Stands (top and bottom) with tier lines.
    g.fillStyle = PALETTE.stand;
    g.fillRect(0, 56, W, 50);
    g.fillRect(0, 480, W, 52);
    g.fillStyle = PALETTE.standDark;
    g.fillRect(0, 56, W, 6);
    g.fillRect(0, 480, W, 6);
    for (let y = 72; y < 104; y += 10) {
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(0, y, W, 2);
    }
    for (let y = 496; y < 528; y += 10) {
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(0, y, W, 2);
    }
    // Floodlight towers in the four corners + light cones onto the pitch.
    drawFloodlight(g, 8, 8);
    drawFloodlight(g, W - 8, 8);
    drawFloodlight(g, 8, H - 8);
    drawFloodlight(g, W - 8, H - 8);
    // Ad boards above and below the pitch.
    drawAdBoards(g, 106, ['TARKAM', 'GARUDA', 'MACAN', 'KILAT', 'TARKAM']);
    drawAdBoards(g, 464, ['KILAT', 'TARKAM', 'GARUDA', 'MACAN', 'KILAT']);
    // The pitch: mowing stripes, grass speckles, soft vignette.
    for (let i = 0; i < 12; i += 1) {
      g.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      g.fillRect(PITCH.x + (i * PITCH.width) / 12, PITCH.y, PITCH.width / 12 + 1, PITCH.height);
    }
    for (let i = 0; i < 700; i += 1) {
      g.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      g.fillRect(PITCH.x + random() * PITCH.width, PITCH.y + random() * PITCH.height, 2, 2);
    }
    const glow = g.createRadialGradient(480, 292, 80, 480, 292, 560);
    glow.addColorStop(0, 'rgba(255,233,168,0.16)');
    glow.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = glow;
    g.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Pitch markings: boundary, halfway line, centre circle + spot, boxes,
    // penalty spots, arcs, corner arcs.
    g.strokeStyle = PALETTE.line;
    g.lineWidth = 2.5;
    g.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    g.beginPath();
    g.moveTo(480, PITCH.y);
    g.lineTo(480, PITCH_BOTTOM);
    g.stroke();
    g.beginPath();
    g.arc(480, GOAL_CENTRE_Y, 62, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = PALETTE.line;
    g.beginPath();
    g.arc(480, GOAL_CENTRE_Y, 3.5, 0, Math.PI * 2);
    g.fill();
    // Penalty boxes (left and right).
    g.strokeRect(PITCH.x, 192, 118, 200);
    g.strokeRect(PITCH_RIGHT - 118, 192, 118, 200);
    // Six-yard boxes.
    g.strokeRect(PITCH.x, 232, 52, 120);
    g.strokeRect(PITCH_RIGHT - 52, 232, 52, 120);
    // Penalty spots + arcs.
    g.beginPath();
    g.arc(PITCH.x + 84, GOAL_CENTRE_Y, 3.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(PITCH_RIGHT - 84, GOAL_CENTRE_Y, 3.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(PITCH.x + 84, GOAL_CENTRE_Y, 52, -0.9, 0.9);
    g.stroke();
    g.beginPath();
    g.arc(PITCH_RIGHT - 84, GOAL_CENTRE_Y, 52, Math.PI - 0.9, Math.PI + 0.9);
    g.stroke();
    // Corner arcs.
    for (const [cx, cy, a0] of [[PITCH.x, PITCH.y, 0], [PITCH_RIGHT, PITCH.y, Math.PI / 2], [PITCH.x, PITCH_BOTTOM, -Math.PI / 2], [PITCH_RIGHT, PITCH_BOTTOM, Math.PI]]) {
      g.beginPath();
      g.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
      g.stroke();
    }
    // Vignette over the whole stadium.
    const vig = g.createRadialGradient(480, 270, 200, 480, 270, 620);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
  }

  function drawFloodlight(g, x, y) {
    g.strokeStyle = '#3a4266';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x < 480 ? x + 26 : x - 26, y < 270 ? y + 30 : y - 30);
    g.stroke();
    g.fillStyle = PALETTE.flood;
    g.beginPath();
    g.arc(x < 480 ? x + 26 : x - 26, y < 270 ? y + 30 : y - 30, 7, 0, Math.PI * 2);
    g.fill();
    const cone = g.createRadialGradient(480, 292, 40, 480, 292, 480);
    cone.addColorStop(0, 'rgba(255,233,168,0.10)');
    cone.addColorStop(1, 'rgba(255,233,168,0)');
    g.fillStyle = cone;
    g.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  }

  function drawAdBoards(g, y, words) {
    const bw = W / words.length;
    words.forEach((word, i) => {
      g.fillStyle = i % 2 === 0 ? '#f8f9fa' : '#ffd43b';
      g.fillRect(i * bw + 2, y, bw - 4, 14);
      g.fillStyle = i % 2 === 0 ? '#14161f' : '#7a5200';
      g.font = 'bold 10px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(word, i * bw + bw / 2, y + 7.5);
    });
  }

  /** Draw one goal (posts + net) at the left or right edge of the pitch. */
  function drawGoal(g, side, shake) {
    const isLeft = side === 'left';
    const lineX = isLeft ? PITCH.x : PITCH_RIGHT;
    const outX = isLeft ? lineX - GOAL.depth : lineX + GOAL.depth;
    const jx = shake > 0 ? Math.sin(performance.now() / 28) * shake * 3 : 0;
    // Net: box behind the goal line, drawn as a grid.
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 4; i += 1) {
      const yy = GOAL.mouthTop + (i * (GOAL.mouthBottom - GOAL.mouthTop)) / 4;
      g.moveTo(lineX + jx, yy);
      g.lineTo(outX + jx, yy - 6 + (i * 12) / 4);
    }
    for (let i = 0; i <= 4; i += 1) {
      const xx = lineX + ((outX - lineX) * i) / 4 + jx;
      g.moveTo(xx, GOAL.mouthTop);
      g.lineTo(xx, GOAL.mouthBottom);
    }
    g.stroke();
    // Back of the net.
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.moveTo(outX + jx, GOAL.mouthTop - 6);
    g.lineTo(outX + jx, GOAL.mouthBottom + 6);
    g.stroke();
    // Posts (white, thick) and crossbar ends.
    g.strokeStyle = '#ffffff';
    g.lineWidth = GOAL.post;
    g.beginPath();
    g.moveTo(lineX, GOAL.mouthTop);
    g.lineTo(lineX, GOAL.mouthBottom);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(lineX, GOAL.mouthTop, 4, 0, Math.PI * 2);
    g.arc(lineX, GOAL.mouthBottom, 4, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  /** Draw the ball: trail, ellipse shadow, rising z, pentagon pattern. */
  function drawBall(g, ball) {
    const b = ball;
    // Trail: fading white streaks behind a fast ball.
    for (let i = 0; i < b.trail.length; i += 1) {
      const t = b.trail[i];
      const frac = (i + 1) / b.trail.length;
      g.fillStyle = `rgba(255,255,255,${0.10 * frac})`;
      g.beginPath();
      g.arc(t.x, t.y, BALL_RADIUS * frac, 0, Math.PI * 2);
      g.fill();
    }
    // Shadow shrinks as the ball rises.
    const shadowScale = Math.max(0.45, 1 - b.z / 220);
    g.fillStyle = 'rgba(0,0,0,0.30)';
    g.beginPath();
    g.ellipse(b.x, b.y + 8, 9 * shadowScale, 3.2 * shadowScale, 0, 0, Math.PI * 2);
    g.fill();
    // The ball itself grows slightly with height.
    const r = BALL_RADIUS * (1 + b.z / 500);
    const cy = b.y - b.z;
    g.save();
    g.translate(b.x, cy);
    g.rotate(b.spin);
    g.fillStyle = b.golden ? '#ffd43b' : '#ffffff';
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = b.golden ? '#f08c00' : '#14161f';
    g.lineWidth = 1;
    g.stroke();
    // Pentagon + spokes, the classic ball pattern.
    g.fillStyle = b.golden ? '#7a5200' : '#14161f';
    g.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r * 0.42;
      const py = Math.sin(a) * r * 0.42;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = b.golden ? '#7a5200' : '#14161f';
    g.lineWidth = 0.8;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
      g.lineTo(Math.cos(a) * (r - 0.5), Math.sin(a) * (r - 0.5));
      g.stroke();
    }
    g.restore();
    // Golden glow ring so the golden ball reads at speed.
    if (b.golden) {
      g.save();
      g.strokeStyle = `rgba(255, 212, 59, ${0.55 + Math.sin(performance.now() / 150) * 0.25})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(b.x, cy, r + 4, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }

  /**
   * Paint one frame. `world` is the world state, `screen` one of the
   * SCREEN_* names, `best` the saved best result, `paused`/`help` overlays
   * are DOM; the canvas only draws the dim behind them.
   */
  function draw(world, screen, best) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(stadium, 0, 0);
    // Crowd: dots that jump in a wave while crowdWave runs.
    const wave = world.crowdWave > 0 ? Math.sin(performance.now() / 90) * 3 : 0;
    for (let i = 0; i < crowd.length; i += 1) {
      const c = crowd[i];
      const jump = world.crowdWave > 0 ? Math.abs(Math.sin(performance.now() / 240 + c.phase)) * -4 : 0;
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y + jump + (c.y < 200 ? wave : -wave), 3, 3);
    }
    const shakeL = world.netSide === 'left' ? world.netShake : 0;
    const shakeR = world.netSide === 'right' ? world.netShake : 0;
    drawGoal(ctx, 'left', shakeL);
    drawGoal(ctx, 'right', shakeR);
    // Ball first (under players), then shadows, then players.
    drawBall(ctx, world.ball);
    drawPlayerShadow(ctx, world.home);
    drawPlayerShadow(ctx, world.away);
    drawPlayer(ctx, world.home);
    drawPlayer(ctx, world.away);
    drawChargeBar(ctx, world.home);
    // Confetti on top of the pitch.
    for (let i = 0; i < world.confetti.length; i += 1) {
      const c = world.confetti[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
    drawScoreboard(ctx, world);
    drawBanner(ctx, world.banner);
    void best;
    void screen;
  }

  return { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_HELP };
}
