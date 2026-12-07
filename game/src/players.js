// Drawing one footballer: a 44 px vector player (head 10, body 14, legs
// 16) built from separate body parts — head, torso with shirt number, two
// arms, two legs — so the pose changes with the run cycle, the kick swing,
// the goal celebration and the disappointment slump. No sprites, no images.
// `drawPlayer(ctx, p)` reads the player's animation state only.

import { PLAYER } from './config.js';

const SKIN = '#f2c89b';
const SKIN_DARK = '#c98d5a';
const HAIR = '#1f2430';
const BOOT = '#14161f';

/** Draw the soft ellipse shadow under a player (cheap: no shadowBlur). */
export function drawPlayerShadow(ctx, p) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 23, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a footballer centred at (p.x, p.y), 44 px tall from hair to boots.
 * The run cycle is a sine phase: legs swing opposite, arms counter the
 * legs, the body leans forward and bobs. Kicking swings the leg back then
 * forward; celebrating jumps with both arms up; disappointment slumps.
 */
export function drawPlayer(ctx, p) {
  const team = p.team;
  const dir = p.facing;
  const x = p.x;
  const y = p.y;
  const phase = p.runPhase;
  const moving = p.moving;
  const celebrating = p.celebrate > 0;
  const sad = p.disappointed > 0;
  const kickSwing = p.kickCooldown > 0.2 ? (0.35 - p.kickCooldown) / 0.15 : 0;

  // Pose angles, all from the run phase so the step rate follows speed.
  const legSwing = moving ? Math.sin(phase) * 0.85 : 0;
  const legSwing2 = moving ? Math.sin(phase + Math.PI) * 0.85 : 0;
  const armSwing = moving ? Math.sin(phase + Math.PI) * 0.7 : 0.12;
  const armSwing2 = moving ? Math.sin(phase) * 0.7 : -0.12;
  const bob = moving ? Math.abs(Math.sin(phase)) * -2 : Math.sin(phase * 0.2) * 0.8;
  const lean = moving ? 0.16 : 0;
  const jump = celebrating ? -Math.abs(Math.sin(p.celebrate * 9)) * 9 : 0;

  ctx.save();
  ctx.translate(x, y + bob + jump);
  if (sad) ctx.rotate(0.12 * dir);
  else ctx.rotate(lean * dir);

  const headY = -17;
  const torsoTop = -12;
  const torsoH = 14;
  const hipY = torsoTop + torsoH; // 2
  const legLen = 16;

  // --- back leg + back arm (darker shade) ----------------------------------
  const thighBack = team.shorts === '#ffffff' ? '#c9cedb' : '#23252e';
  const backLeg = kickSwing > 0 ? -kickSwing * 1.1 : legSwing2;
  drawLimb(ctx, -3, hipY, backLeg, legLen, thighBack, team.socks, BOOT, true);
  ctx.strokeStyle = shade(team.shirt);
  ctx.lineWidth = 3.5;
  drawArm(ctx, -dir * 2, torsoTop + 3, armSwing2, dir);

  // --- torso: shirt with number, trim, shorts --------------------------------
  ctx.fillStyle = team.shirt;
  roundRect(ctx, -7, torsoTop, 14, torsoH, 3);
  ctx.fill();
  ctx.fillStyle = team.trim;
  ctx.fillRect(-7, torsoTop + torsoH - 2.5, 14, 2.5);
  // Shirt number, readable at screenshot size.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(team.number), 0, torsoTop + torsoH / 2 - 1);
  // Shorts.
  ctx.fillStyle = team.shorts;
  ctx.fillRect(-6, hipY, 12, 5);

  // --- front leg + front arm ---------------------------------------------------
  const frontLeg = kickSwing > 0 ? kickSwing * 1.3 : legSwing;
  drawLimb(ctx, 3, hipY, frontLeg, legLen, team.shorts, team.socks, BOOT, false);
  ctx.strokeStyle = team.shirt;
  ctx.lineWidth = 3.5;
  if (celebrating) {
    // Both arms up in celebration.
    drawArm(ctx, -dir * 2, torsoTop + 3, -2.4, dir);
    drawArm(ctx, dir * 5, torsoTop + 3, -2.4, dir);
  } else {
    drawArm(ctx, dir * 5, torsoTop + 3, armSwing, dir);
  }

  // --- head: skin, hair, facing eye --------------------------------------------
  ctx.fillStyle = p.team.key === 'home' ? SKIN : SKIN_DARK;
  ctx.beginPath();
  ctx.arc(dir * 1.5, headY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Hair cap on top, swept toward the facing direction.
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.arc(dir * 1.5, headY - 1.5, 5.2, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillRect(dir > 0 ? -2 : -4, headY - 6.5, 6, 2.5);
  // Eye dot so the facing direction reads at a glance.
  ctx.fillStyle = '#14161f';
  ctx.beginPath();
  ctx.arc(dir * 4, headY, 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // --- stamina bar under the player (only when it is not full) ------------------
  if (p.stamina < PLAYER.staminaMax - 1) {
    const w = 30;
    const frac = p.stamina / PLAYER.staminaMax;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + 27, w, 5);
    ctx.fillStyle = p.exhausted ? '#ff6b6b' : frac > 0.45 ? '#69db7c' : '#ffd43b';
    ctx.fillRect(p.x - w / 2 + 1, p.y + 28, (w - 2) * frac, 3);
    ctx.restore();
  }
}

function drawLimb(ctx, hipX, hipY, swing, len, thighColor, sockColor, bootColor, isBack) {
  const kneeX = hipX + Math.sin(swing) * len * 0.5;
  const kneeY = hipY + Math.cos(swing) * len * 0.5;
  const footX = hipX + Math.sin(swing * 1.15) * len;
  const footY = hipY + Math.cos(swing * 1.15) * len;
  ctx.save();
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (isBack) ctx.globalAlpha = 0.75;
  // Thigh (shorts colour) then shin (sock colour).
  ctx.strokeStyle = thighColor;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.stroke();
  ctx.strokeStyle = sockColor;
  ctx.beginPath();
  ctx.moveTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();
  // Boot.
  ctx.fillStyle = bootColor;
  ctx.beginPath();
  ctx.ellipse(footX + 1.5, footY, 4.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawArm(ctx, shoulderX, shoulderY, swing, dir) {
  const handX = shoulderX + Math.sin(swing) * 9 * dir + (swing < -2 ? dir * 2 : 0);
  const handY = shoulderY + Math.cos(swing) * 9;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(handX, handY);
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - 45);
  const g = Math.max(0, ((n >> 8) & 255) - 45);
  const b = Math.max(0, (n & 255) - 45);
  return `rgb(${r},${g},${b})`;
}
