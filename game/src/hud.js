// The TV-broadcast HUD: the scoreboard pill (team chips + names + score +
// the countdown clock), the golden-ball indicator, the goal streak, and the
// centre-screen banners (GOL! / GOL EMAS! / GOLDEN GOAL / FULL TIME).
// All text is drawn over dark translucent panels so it stays readable on
// the bright pitch. Text is at least 10 px everywhere.

import { FONT, PALETTE, TEAMS } from './config.js';

export function formatClock(remaining) {
  const total = Math.max(0, Math.ceil(remaining));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** The scoreboard pill across the top centre of the screen. */
export function drawScoreboard(ctx, state) {
  const cx = 480;
  const y = 8;
  const w = 384;
  const h = 44;
  const x = cx - w / 2;

  ctx.save();
  // Panel.
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Team chips: wide enough that the 6-letter name and the score never touch.
  drawChip(ctx, x + 10, y + 8, 104, 28, TEAMS.home, state.scoreHome);
  drawChip(ctx, x + w - 114, y + 8, 104, 28, TEAMS.away, state.scoreAway);
  // Clock in the middle.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatClock(state.remaining), cx, y + h / 2 - 1);
  // Golden-ball dot on the clock when the golden ball is live.
  if (state.goldenBall.active) {
    const pulse = 0.7 + Math.sin(performance.now() / 130) * 0.3;
    ctx.fillStyle = `rgba(255, 212, 59, ${pulse})`;
    ctx.beginPath();
    ctx.arc(cx + 52, y + h / 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5200';
    ctx.font = 'bold 10px ' + FONT;
    ctx.fillText('×2', cx + 52, y + h / 2 + 0.5);
  }
  ctx.restore();

  // Streak + golden-ball line under the pill.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px ' + FONT;
  let sub = '';
  if (state.goldenBall.active) sub = `BOLA EMAS — GOL ×2 · ${Math.ceil(state.goldenBall.endsIn)} dtk`;
  else if (state.goldenGoal) sub = 'GOLDEN GOAL — GOL BERIKUTNYA MENANG';
  else if (state.streakHome >= 2) sub = `GARUDA STREAK ${state.streakHome} GOL`;
  else if (state.streakAway >= 2) sub = `MACAN STREAK ${state.streakAway} GOL`;
  else sub = `Bola Emas dalam ${Math.ceil(state.goldenBall.nextIn)} dtk`;
  const tw = ctx.measureText(sub).width + 20;
  ctx.fillStyle = 'rgba(8, 12, 30, 0.65)';
  roundRect(ctx, cx - tw / 2, y + h + 4, tw, 20, 9);
  ctx.fill();
  ctx.fillStyle = state.goldenBall.active || state.goldenGoal ? PALETTE.gold : PALETTE.muted;
  ctx.fillText(sub, cx, y + h + 14.5);
  ctx.restore();
}

function drawChip(ctx, x, y, w, h, team, score) {
  ctx.fillStyle = team.shirt;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px ' + FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.name, x + 8, y + h / 2 + 0.5);
  ctx.font = 'bold 19px ' + FONT;
  ctx.textAlign = 'right';
  ctx.fillText(String(score), x + w - 9, y + h / 2 + 0.5);
  ctx.textAlign = 'left';
}

/** Kick-charge bar above the home player while a kick is charging. */
export function drawChargeBar(ctx, player) {
  if (!player.charging) return;
  const w = 44;
  const x = player.x - w / 2;
  const y = player.y - 34;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 1, y - 1, w + 2, 8, 4);
  ctx.fill();
  ctx.fillStyle = player.kickCharge > 0.66 ? '#ff6b6b' : player.kickCharge > 0.33 ? PALETTE.gold : '#69db7c';
  ctx.fillRect(x, y, w * player.kickCharge, 6);
  ctx.restore();
}

/** Centre-screen banner with a pop-in scale (GOL!, GOL EMAS!, FULL TIME). */
export function drawBanner(ctx, banner) {
  if (!banner) return;
  const progress = Math.min(1, banner.t / 0.22);
  const fadeOut = banner.t > banner.duration - 0.3 ? Math.max(0, (banner.duration - banner.t) / 0.3) : 1;
  const scale = 0.6 + 0.4 * easeOutBack(progress);
  ctx.save();
  ctx.globalAlpha = fadeOut;
  ctx.translate(480, 260);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px ' + FONT;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(banner.text, 0, 0);
  ctx.fillStyle = banner.text.includes('EMAS') || banner.text.includes('GOLDEN') ? PALETTE.gold : '#ffffff';
  ctx.fillText(banner.text, 0, 0);
  if (banner.sub) {
    ctx.font = 'bold 18px ' + FONT;
    ctx.lineWidth = 5;
    ctx.strokeText(banner.sub, 0, 44);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(banner.sub, 0, 44);
  }
  ctx.restore();
}

/** "PAUSED" / "KICKOFF" small centre label. */
export function drawCentreLabel(ctx, text, sub) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(8, 12, 30, 0.72)';
  const w = Math.max(180, ctx.measureText(text).width + 60);
  roundRect(ctx, 480 - w / 2, 240, w, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px ' + FONT;
  ctx.fillText(text, 480, 262);
  if (sub) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px ' + FONT;
    ctx.fillText(sub, 480, 288);
  }
  ctx.restore();
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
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
