// TARKAM KILAT 1v1 — boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. Screens: title, play,
// paused, help, over. The title screen runs a live autopilot match behind
// the menu, so the first frame is already a game.
//
// ?seed=N fixes the random pattern. ?shot=play|golden|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__world exposes the live
// state for automated tests; window.__fps reports the measured frame rate.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULL_TIME, EVENT_GOAL, EVENT_GOLDEN_BALL_OFF, EVENT_GOLDEN_BALL_ON, EVENT_GOLDEN_GOAL, EVENT_KICK } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { decidePlayerAutopilot } from './ai.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = 960 * dpr;
canvas.height = 540 * dpr;
canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);

const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

// --- DOM overlays -------------------------------------------------------------
const overlays = {
  menu: document.getElementById('menu'),
  pause: document.getElementById('pause'),
  help: document.getElementById('help'),
  end: document.getElementById('end'),
};
const bestLine = document.getElementById('best-line');
const endScore = document.getElementById('end-score');
const endTitle = document.getElementById('end-title');
const endStats = document.getElementById('end-stats');
const helpBtn = document.getElementById('help-btn');
const muteBtn = document.getElementById('mute-btn');
const kickBtn = document.getElementById('kick-btn');

function showOverlay(name) {
  for (const [key, el] of Object.entries(overlays)) {
    if (el) el.hidden = key !== name;
  }
}
function hideOverlays() {
  for (const el of Object.values(overlays)) if (el) el.hidden = true;
}

function refreshBestLine() {
  if (bestLine) {
    const best = readBest();
    bestLine.textContent = best > 0
      ? `Skor terbaik: Garuda ${best} — kalahkan itu!`
      : 'Belum ada skor terbaik — jadilah yang pertama!';
  }
}

function fillEndScreen() {
  const s = world.state;
  const winner = s.winner;
  const winnerEl = document.getElementById('end-winner');
  if (endTitle) endTitle.textContent = 'FULL TIME';
  if (winnerEl) {
    winnerEl.textContent = winner === 'home' ? '★ GARUDA MENANG! ★' : winner === 'away' ? '★ MACAN MENANG! ★' : 'SERI — GOLDEN GOAL TAK TERJADI';
  }
  if (endScore) endScore.textContent = `${s.scoreHome} — ${s.scoreAway}`;
  if (endStats) {
    const st = s.stats;
    endStats.textContent =
      `Tembakan Garuda ${st.shotsHome} · Macan ${st.shotsAway} · ` +
      `Penyelamatan Garuda ${st.savesHome} · Macan ${st.savesAway} · ` +
      `Gol bola emas ${s.goldenBall.goalsDoubled}`;
  }
}

// --- shot mode ------------------------------------------------------------------
function runShot(name) {
  let scene;
  try {
    scene = stageShot(name, world);
  } catch (err) {
    document.body.setAttribute('data-shot-error', String(err && err.message ? err.message : err));
    throw err;
  }
  if (scene.screen === 'over') {
    // The canvas banner (FULL TIME / GOLDEN GOAL) would show through the
    // end overlay and collide with its text: clear it, the overlay carries
    // the result now.
    world.state.banner = null;
    fillEndScreen();
    showOverlay('end');
  } else {
    hideOverlays();
  }
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// --- live game ------------------------------------------------------------------
function runGame() {
  let screen = 'title';
  let screenBeforeHelp = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevKickHeld = false;
  let frames = 0;
  let fpsWindowStart = performance.now();
  window.__fps = 0;
  window.__frames = 0;

  function announce(message) {
    if (status) status.textContent = message;
  }

  function startMatch() {
    world.reset('home');
    accumulator = 0;
    screen = 'play';
    hideOverlays();
    audio.unlock();
    audio.whistle(1);
    announce('Laga dimulai. Garuda lawan Macan, 90 detik. Cetak gol sebanyak-banyaknya!');
  }

  function backToMenu() {
    world.reset('home');
    screen = 'title';
    showOverlay('menu');
    refreshBestLine();
    announce('Menu utama. Tekan Enter atau MULAI LAGA untuk bermain.');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    screen = 'paused';
    showOverlay('pause');
    announce('Jeda.');
  }

  function resumeGame() {
    if (screen !== 'paused') return;
    screen = 'play';
    hideOverlays();
    announce('Lanjut.');
  }

  function openHelp() {
    if (screen === 'help') return;
    screenBeforeHelp = screen;
    screen = 'help';
    showOverlay('help');
    announce('Bantuan. Game dijeda.');
  }

  function closeHelp() {
    if (screen !== 'help') return;
    screen = screenBeforeHelp;
    if (screen === 'play') hideOverlays();
    else if (screen === 'title') showOverlay('menu');
    else if (screen === 'paused') showOverlay('pause');
    else if (screen === 'over') showOverlay('end');
    announce('Bantuan ditutup.');
  }

  function endMatch() {
    screen = 'over';
    const s = world.state;
    const margin = s.scoreHome - s.scoreAway;
    if (s.winner === 'home' && margin > best) {
      best = margin;
      saveBest(best);
    }
    fillEndScreen();
    showOverlay('end');
    audio.whistle(3);
    announce(`Full time. Garuda ${s.scoreHome}, Macan ${s.scoreAway}.`);
  }

  function toggleMute() {
    const muted = audio.toggleMute();
    if (muteBtn) muteBtn.textContent = muted ? '🔇' : '🔊';
    if (muteBtn) muteBtn.setAttribute('aria-label', muted ? 'Nyalakan suara (M)' : 'Matikan suara (M)');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) toggleMute();
    if (actions & ACTION_HELP) {
      if (screen === 'help') closeHelp();
      else openHelp();
      return;
    }
    if (screen === 'title') {
      if (actions & ACTION_CONFIRM) startMatch();
    } else if (screen === 'play') {
      if (actions & ACTION_PAUSE) pauseGame();
      else if (actions & ACTION_RESTART) startMatch();
    } else if (screen === 'paused') {
      if (actions & ACTION_PAUSE || actions & ACTION_CONFIRM) resumeGame();
      else if (actions & ACTION_RESTART) startMatch();
    } else if (screen === 'over') {
      if (actions & ACTION_CONFIRM || actions & ACTION_RESTART) startMatch();
    } else if (screen === 'help') {
      if (actions & ACTION_PAUSE || actions & ACTION_CONFIRM) closeHelp();
    }
  }

  /** The home player's kick input for this step, from held keys / mouse. */
  function kickInput() {
    const held = input.kickHeld();
    const released = prevKickHeld && !held;
    prevKickHeld = held;
    let angle = 0;
    if (held || released) {
      const mouse = input.mouse();
      const b = world.state.ball;
      angle = Math.atan2(mouse.y - b.y, mouse.x - b.x);
      // A mouse still at the centre means "shoot at their goal".
      if (Math.hypot(mouse.x - b.x, mouse.y - b.y) < 30) {
        angle = Math.atan2(292 - b.y, 936 - b.x);
      }
    }
    return { kickHeld: held, kickReleased: released, kickAngle: angle };
  }

  function stepPlay() {
    const move = input.moveVector();
    const kick = kickInput();
    const events = world.step(STEP, {
      move,
      sprint: input.sprinting(),
      kickHeld: kick.kickHeld,
      kickReleased: kick.kickReleased,
      kickAngle: kick.kickAngle,
    });
    if (events & EVENT_KICK) audio.kick(520);
    if (events & EVENT_GOLDEN_BALL_ON) audio.chime();
    if (events & EVENT_GOAL) {
      audio.whistle(2);
      audio.cheer(1.8);
    }
    if (events & EVENT_GOLDEN_GOAL) {
      audio.whistle(3);
      audio.cheer(2.5);
    }
    if (events & EVENT_FULL_TIME || world.state.status === 'over') endMatch();
  }

  /** Title-screen attract mode: both sides on autopilot behind the menu. */
  function stepTitle() {
    const s = world.state;
    const pm = decidePlayerAutopilot(world.home, { ball: s.ball, ai: world.away });
    const input0 = {
      move: { x: pm.x, y: pm.y },
      sprint: false,
      kickHeld: false,
      kickReleased: false,
      kickAngle: pm.kickAngle || 0,
    };
    if (pm.kick) {
      input0.kickHeld = true;
      input0.kickReleased = true;
      world.home.kickCharge = 0.9;
      world.home.charging = true;
    }
    world.step(STEP, input0);
    if (world.state.status === 'over' || world.state.remaining <= 0) world.reset('home');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    window.__currentScreen = screen;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'title') {
      while (accumulator >= STEP) {
        stepTitle();
        accumulator -= STEP;
      }
    } else if (screen === 'play') {
      while (accumulator >= STEP && screen === 'play') {
        stepPlay();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
    frames += 1;
    window.__frames = frames;
    if (now - fpsWindowStart >= 1000) {
      window.__fps = Math.round((frames * 1000) / (now - fpsWindowStart));
      frames = 0;
      fpsWindowStart = now;
    }
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') pauseGame();
  });

  // DOM buttons (menu, pause, help, end, HUD).
  document.getElementById('start-btn')?.addEventListener('click', () => { audio.unlock(); audio.click(); startMatch(); });
  document.getElementById('how-btn')?.addEventListener('click', () => { audio.unlock(); audio.click(); openHelp(); });
  document.getElementById('resume-btn')?.addEventListener('click', () => { audio.click(); resumeGame(); });
  document.getElementById('pause-restart-btn')?.addEventListener('click', () => { audio.click(); startMatch(); });
  document.getElementById('pause-menu-btn')?.addEventListener('click', () => { audio.click(); backToMenu(); });
  document.getElementById('help-close-btn')?.addEventListener('click', () => { audio.click(); closeHelp(); });
  document.getElementById('again-btn')?.addEventListener('click', () => { audio.click(); startMatch(); });
  document.getElementById('end-menu-btn')?.addEventListener('click', () => { audio.click(); backToMenu(); });
  helpBtn?.addEventListener('click', () => { audio.unlock(); audio.click(); if (screen === 'help') closeHelp(); else openHelp(); });
  muteBtn?.addEventListener('click', () => { audio.unlock(); toggleMute(); });
  kickBtn?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    input.setKickButtonHeld(true);
  });
  kickBtn?.addEventListener('pointerup', () => input.setKickButtonHeld(false));
  kickBtn?.addEventListener('pointercancel', () => input.setKickButtonHeld(false));
  kickBtn?.addEventListener('pointerleave', () => input.setKickButtonHeld(false));

  refreshBestLine();
  showOverlay('menu');
  announce('Tarkam Kilat. Garuda lawan Macan. Tekan Enter atau MULAI LAGA untuk bermain.');
  requestAnimationFrame(frame);
}

// Test hooks: the QA harness reads the live state from these.
window.__world = world.state;
window.__getScreen = () => window.__currentScreen || 'title';
window.__best = readBest;

if (shot) runShot(shot);
else runGame();
