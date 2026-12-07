// The match rules and state, with no drawing and no browser in it: players,
// the ball, goals, the 90-second clock, kickoffs, stamina, golden goal and
// the match statistics. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (banner, whistle, cheer)
// without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns.

import { AI, BALL, GOAL, GOAL_CELEBRATION, GOAL_CENTRE_Y, KICK, KICKOFF_PAUSE, MATCH_SECONDS, PITCH, PITCH_BOTTOM, PITCH_RIGHT, PLAYER, TEAMS } from './config.js';
import { createBall } from './ball.js';
import { decideAi } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_GOLDEN_GOAL = 2;
export const EVENT_FULL_TIME = 4;
export const EVENT_GOLDEN_BALL_ON = 8;
export const EVENT_GOLDEN_BALL_OFF = 16;
export const EVENT_KICK = 32;
export const EVENT_SAVE = 64;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createWorld(random) {
  const ball = createBall();
  const home = makePlayer(TEAMS.home, PITCH.x + 220, GOAL_CENTRE_Y);
  const away = makePlayer(TEAMS.away, PITCH_RIGHT - 220, GOAL_CENTRE_Y);
  away.kickoffSpot = { x: PITCH_RIGHT - 220, y: GOAL_CENTRE_Y };
  home.kickoffSpot = { x: PITCH.x + 220, y: GOAL_CENTRE_Y };

  const state = {
    home, away, ball: ball.state,
    scoreHome: 0, scoreAway: 0,
    remaining: MATCH_SECONDS,
    status: 'play', // play | goal | over
    goldenGoal: false, // tied at 00:00: next goal wins
    winner: null, // 'home' | 'away' | 'draw'
    goldenBall: { active: false, endsIn: 0, nextIn: 25, goalsDoubled: 0 },
    celebration: 0, // seconds left of the goal celebration (clock stopped)
    kickoffPause: 0,
    lastScorer: null,
    streakHome: 0, streakAway: 0,
    stats: { shotsHome: 0, shotsAway: 0, savesHome: 0, savesAway: 0, kicksHome: 0, kicksAway: 0 },
    crowdWave: 0, // seconds of crowd wave left
    netShake: 0, // seconds of net shake left
    netSide: null, // which goal's net is shaking
    confetti: [], // {x,y,vx,vy,color,rot,vr,size}
    banner: null, // {text, sub, t, duration}
    elapsed: 0,
  };

  function makePlayer(team, x, y) {
    return {
      team, x, y, vx: 0, vy: 0, facing: team.key === 'home' ? 1 : -1,
      stamina: PLAYER.staminaMax, exhausted: false,
      kickCooldown: 0, kickCharge: 0, charging: false,
      runPhase: 0, moving: false, speedNow: 0,
      celebrate: 0, disappointed: 0,
      kickoffSpot: { x, y },
      speed: 0, // AI speed, set by decideAi
      state: 'kickoff', // AI state name (home side: unused)
      dribbleTimer: 0,
    };
  }

  function reset(kickoffTeam) {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.remaining = MATCH_SECONDS;
    state.status = 'play';
    state.goldenGoal = false;
    state.winner = null;
    state.goldenBall = { active: false, endsIn: 0, nextIn: 25, goalsDoubled: 0 };
    state.celebration = 0;
    state.kickoffPause = KICKOFF_PAUSE;
    state.lastScorer = null;
    state.streakHome = 0;
    state.streakAway = 0;
    state.stats = { shotsHome: 0, shotsAway: 0, savesHome: 0, savesAway: 0, kicksHome: 0, kicksAway: 0 };
    state.crowdWave = 0;
    state.netShake = 0;
    state.netSide = null;
    state.confetti.length = 0;
    state.banner = null;
    state.elapsed = 0;
    placeForKickoff(kickoffTeam || 'home');
  }

  /** Positions for a kickoff; the team that conceded gets the ball. */
  function placeForKickoff(kickoffTeam) {
    ball.reset(480, GOAL_CENTRE_Y);
    home.x = kickoffTeam === 'home' ? 480 - 30 : PITCH.x + 220;
    home.y = GOAL_CENTRE_Y;
    away.x = kickoffTeam === 'away' ? 480 + 30 : PITCH_RIGHT - 220;
    away.y = GOAL_CENTRE_Y;
    for (const p of [home, away]) {
      p.vx = 0; p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.exhausted = false;
      p.kickCooldown = 0;
      p.kickCharge = 0;
      p.charging = false;
      p.celebrate = 0;
      p.disappointed = 0;
      p.facing = p.team.key === 'home' ? 1 : -1;
    }
  }

  function spawnConfetti(x, y, count) {
    const colours = ['#ffd43b', '#e03131', '#1971c2', '#ffffff', '#ff8787', '#74c0fc'];
    for (let i = 0; i < count; i += 1) {
      if (state.confetti.length >= 150) return;
      state.confetti.push({
        x: x + (random() - 0.5) * 120,
        y: y - random() * 30,
        vx: (random() - 0.5) * 160,
        vy: 40 + random() * 120,
        color: colours[Math.floor(random() * colours.length)],
        rot: random() * Math.PI * 2,
        vr: (random() - 0.5) * 8,
        size: 4 + random() * 5,
      });
    }
  }

  function showBanner(text, sub, duration) {
    state.banner = { text, sub: sub || '', t: 0, duration: duration || 1.4 };
  }

  /** Move one player toward `move` (normalised) for one step, with stamina. */
  function movePlayer(p, move, sprint, dt) {
    const wantSprint = sprint && !p.exhausted && p.stamina > 0;
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed;
    p.speedNow = move.x !== 0 || move.y !== 0 ? speed : 0;
    p.moving = p.speedNow > 0;
    p.vx = move.x * speed;
    p.vy = move.y * speed;
    p.x = clamp(p.x + p.vx * dt, PITCH.x + 10, PITCH_RIGHT - 10);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + 12, PITCH_BOTTOM - 12);
    if (move.x !== 0) p.facing = move.x > 0 ? 1 : -1;
    if (p.moving) p.runPhase += dt * speed * 0.055;
    if (wantSprint) {
      p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
      if (p.stamina <= PLAYER.staminaExhaustedAt) p.exhausted = true;
    } else {
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
      if (p.exhausted && p.stamina >= PLAYER.staminaRecoverAt) p.exhausted = false;
    }
    if (p.kickCooldown > 0) p.kickCooldown -= dt;
    if (p.celebrate > 0) p.celebrate -= dt;
    if (p.disappointed > 0) p.disappointed -= dt;
  }

  /** A soft touch: the ball nudges ahead of a running player (dribbling). */
  function dribbleTouch(p, dt) {
    const b = ball.state;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d > PLAYER.radius + BALL.radius + 2 || d === 0) return;
    const nx = (b.x - p.x) / d;
    const ny = (b.y - p.y) / d;
    const push = 26 + Math.hypot(p.vx, p.vy) * 0.55;
    b.vx += nx * push * dt * 8;
    b.vy += ny * push * dt * 8;
    // Keep the ball from passing through the player.
    const overlap = PLAYER.radius + BALL.radius - d;
    if (overlap > 0) {
      b.x += nx * overlap;
      b.y += ny * overlap;
    }
  }

  /** Strike the ball. Returns true when a kick actually happened. */
  function doKick(p, angle, power, who) {
    const b = ball.state;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d > KICK.range + 6 || p.kickCooldown > 0) return false;
    ball.kick(angle, power);
    p.kickCooldown = KICK.cooldown;
    p.kickCharge = 0;
    p.charging = false;
    if (who === 'home') state.stats.kicksHome += 1;
    else state.stats.kicksAway += 1;
    // A shot on target: fast, toward the opponent's goal.
    const goalX = who === 'home' ? PITCH_RIGHT : PITCH.x;
    if (power >= 420 && Math.abs(Math.atan2(GOAL_CENTRE_Y - b.y, goalX - b.x) - angle) < 0.5) {
      if (who === 'home') state.stats.shotsHome += 1;
      else state.stats.shotsAway += 1;
    }
    return true;
  }

  function onGoal(scorer) {
    const doubled = state.goldenBall.active;
    const points = doubled ? 2 : 1;
    if (scorer === 'home') {
      state.scoreHome += points;
      state.streakHome += 1;
      state.streakAway = 0;
    } else {
      state.scoreAway += points;
      state.streakAway += 1;
      state.streakHome = 0;
    }
    if (doubled) state.goldenBall.goalsDoubled += 1;
    state.lastScorer = scorer;
    state.status = 'goal';
    state.celebration = GOAL_CELEBRATION;
    state.crowdWave = 2.4;
    state.netShake = 0.9;
    state.netSide = scorer === 'home' ? 'right' : 'left';
    const goalX = scorer === 'home' ? PITCH_RIGHT : PITCH.x;
    spawnConfetti(goalX, GOAL_CENTRE_Y, 110);
    const scorerPlayer = scorer === 'home' ? home : away;
    const otherPlayer = scorer === 'home' ? away : home;
    scorerPlayer.celebrate = GOAL_CELEBRATION + 0.6;
    otherPlayer.disappointed = GOAL_CELEBRATION;
    if (state.goldenGoal) {
      state.winner = scorer;
      showBanner('GOLDEN GOAL!', `${scorer === 'home' ? 'GARUDA' : 'MACAN'} MENANG`, 2.2);
      return EVENT_GOAL | EVENT_GOLDEN_GOAL;
    }
    showBanner(doubled ? 'GOL EMAS!' : 'GOL!', doubled ? 'BOLA EMAS — NILAI 2' : `${scorer === 'home' ? 'GARUDA MUDA' : 'MACAN JALANAN'}`, 1.5);
    return EVENT_GOAL;
  }

  function endMatch() {
    state.status = 'over';
    if (state.scoreHome > state.scoreAway) state.winner = 'home';
    else if (state.scoreAway > state.scoreHome) state.winner = 'away';
    else state.winner = 'draw';
    showBanner('FULL TIME', state.winner === 'draw' ? 'SERI' : `${state.winner === 'home' ? 'GARUDA' : 'MACAN'} MENANG`, 2.4);
    return EVENT_FULL_TIME;
  }

  /**
   * One fixed step. `input` is {move:{x,y}, sprint, kickHeld, kickReleased,
   * kickAngle} for the home player; the away player is driven by decideAi.
   * Returns EVENT_* flags. The clock runs only while status is 'play'.
   */
  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;

    // Golden ball schedule: live 10 s out of every 25 s.
    const gb = state.goldenBall;
    if (state.status === 'play') {
      if (!gb.active) {
        gb.nextIn -= dt;
        if (gb.nextIn <= 0) {
          gb.active = true;
          gb.endsIn = 10;
          ball.state.golden = true;
          showBanner('BOLA EMAS!', 'GOL BERIKUTNYA BERNILAI 2', 1.4);
          events |= EVENT_GOLDEN_BALL_ON;
        }
      } else {
        gb.endsIn -= dt;
        if (gb.endsIn <= 0) {
          gb.active = false;
          gb.nextIn = 25;
          ball.state.golden = false;
          events |= EVENT_GOLDEN_BALL_OFF;
        }
      }
    }

    if (state.status === 'goal') {
      state.celebration -= dt;
      if (state.crowdWave > 0) state.crowdWave -= dt;
      if (state.netShake > 0) state.netShake -= dt;
      stepConfetti(dt);
      if (state.banner) state.banner.t += dt;
      if (state.celebration <= 0) {
        if (state.winner) {
          state.status = 'over';
          return events | EVENT_FULL_TIME;
        }
        placeForKickoff(state.lastScorer === 'home' ? 'away' : 'home');
        state.kickoffPause = KICKOFF_PAUSE;
        state.status = 'play';
      }
      return events;
    }
    if (state.status === 'over') {
      stepConfetti(dt);
      if (state.banner) state.banner.t += dt;
      return events;
    }

    // status === 'play'
    if (state.kickoffPause > 0) {
      state.kickoffPause -= dt;
      if (state.banner) state.banner.t += dt;
      return events;
    }

    // The clock runs only while the match is really playing.
    state.remaining -= dt;
    if (state.remaining <= 0) {
      state.remaining = 0;
      if (state.scoreHome === state.scoreAway) {
        state.goldenGoal = true;
        showBanner('GOLDEN GOAL', 'GOL BERIKUTNYA MENANG', 2.0);
      } else {
        return events | endMatch();
      }
    }

    // --- home player --------------------------------------------------------
    movePlayer(home, input.move, input.sprint, dt);
    if (input.kickHeld && home.kickCooldown <= 0) {
      home.charging = true;
      home.kickCharge = Math.min(1, home.kickCharge + dt / 0.85);
    }
    if (input.kickReleased && home.charging) {
      const power = KICK.minPower + (KICK.maxPower - KICK.minPower) * home.kickCharge;
      // The charge is spent whether or not the ball was in range: a whiff
      // must not leave a full charge waiting for the next release.
      home.charging = false;
      home.kickCharge = 0;
      if (doKick(home, input.kickAngle, power, 'home')) events |= EVENT_KICK;
    }
    dribbleTouch(home, dt);

    // --- away AI ------------------------------------------------------------
    const aiMove = decideAi(away, { ball: ball.state, player: home, scores: { home: state.scoreHome, away: state.scoreAway }, status: 'play' });
    movePlayer(away, { x: aiMove.x, y: aiMove.y }, aiMove.sprint || false, dt);
    if (aiMove.kick) {
      if (doKick(away, aiMove.kickAngle, aiMove.kickPower, 'away')) events |= EVENT_KICK;
    }
    dribbleTouch(away, dt);

    // --- ball ----------------------------------------------------------------
    ball.step(dt);
    ball.bounceOffPosts();
    // Goalkeeper block: a defender standing near their own goal line kills
    // a fast incoming shot instead of watching it fly past. This is the
    // save mechanic — without it every close shot is a goal.
    const b = ball.state;
    if (b.vx > 320 && b.x > PITCH_RIGHT - 110 && Math.abs(b.x - away.x) < 55 && Math.abs(b.y - away.y) < 55) {
      b.vx = -b.vx * 0.45;
      b.vy += (b.y - away.y) * 2.5;
      state.stats.savesAway += 1;
      events |= EVENT_SAVE;
    } else if (b.vx < -320 && b.x < PITCH.x + 110 && Math.abs(b.x - home.x) < 55 && Math.abs(b.y - home.y) < 55) {
      b.vx = -b.vx * 0.45;
      b.vy += (b.y - home.y) * 2.5;
      state.stats.savesHome += 1;
      events |= EVENT_SAVE;
    }
    const side = ball.goalSide();
    if (side) {
      return events | onGoal(side);
    }

    if (state.crowdWave > 0) state.crowdWave -= dt;
    if (state.netShake > 0) state.netShake -= dt;
    stepConfetti(dt);
    if (state.banner) {
      state.banner.t += dt;
      if (state.banner.t > state.banner.duration) state.banner = null;
    }
    return events;
  }

  function stepConfetti(dt) {
    for (let i = state.confetti.length - 1; i >= 0; i -= 1) {
      const c = state.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 60 * dt;
      c.rot += c.vr * dt;
      if (c.y > 540) state.confetti.splice(i, 1);
    }
  }

  reset('home');
  return { state, home, away, ball, reset, step, doKick, showBanner, spawnConfetti, placeForKickoff };
}
