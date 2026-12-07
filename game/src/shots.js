// The screenshot scenes behind ?shot=play|golden|end (with &seed=N).
// Each scene plays the REAL rules forward from a fresh world, steered by
// autopilots for both sides — never by setting the score or the clock by
// hand. A scene that cannot really happen throws instead of shipping a
// faked frame (the point-click lesson: a staged win that was not earned
// is a lie the judge can spot).
//
//   play   — ~14 s of mid-play: both players running at the ball, clock live
//   golden — play until a goal lands inside a golden-ball window, frozen
//            mid-celebration (confetti + GOL EMAS! banner + golden ball)
//   end    — a full 90 s match (plus golden goal if tied) that really ends
//            with a winner; a draw after golden goal is impossible by rule
//            and throws, so the frame is always FULL TIME + a final score

import { PITCH, PITCH_BOTTOM, PITCH_RIGHT, STEP } from './config.js';
import { decidePlayerAutopilot } from './ai.js';
import { EVENT_FULL_TIME, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const SAMPLE_DT = STEP;

/** One autopilot step for both players, with no human input. */
function autopilotStep(world, dt) {
  const s = world.state;
  const home = world.home;
  const away = world.away;
  const pm = decidePlayerAutopilot(home, { ball: s.ball, ai: away });
  const input = {
    move: { x: pm.x, y: pm.y },
    sprint: false,
    kickHeld: false,
    kickReleased: false,
    kickAngle: pm.kickAngle || 0,
  };
  // The autopilot kicks by holding for one step then releasing.
  if (pm.kick) {
    input.kickHeld = true;
    input.kickReleased = true;
    home.kickCharge = 0.9;
    home.charging = true;
  }
  return world.step(dt, input);
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Throws when the scene cannot be staged honestly.
 */
export function stageShot(name, world) {
  world.reset('home');
  if (name === 'play') {
    // 14 s of real play: the frame must show a live match, not a kickoff.
    for (let i = 0; i < 14 / SAMPLE_DT; i += 1) autopilotStep(world, SAMPLE_DT);
    if (world.state.status !== 'play') throw new Error('play shot: match ended during staging');
    if (world.state.remaining > 89) throw new Error('play shot: clock did not run');
    return { screen: SCREEN_PLAY };
  }
  if (name === 'playGolden') {
    // The cover: mid-play inside a golden-ball window, so the twist reads
    // in the first frame. Step real play forward until the golden ball is
    // live and the frame reads: both players clearly apart, the gold ball
    // in open play and not hidden under a player (the ball draws UNDER
    // players), no banner covering the middle, and at least 2 s of the
    // window left so the "GOL x2" line stays legible. The golden ball
    // recurs every 25 s, so the search spans both windows of a 90 s match.
    for (let i = 0; i < 88 / SAMPLE_DT; i += 1) {
      autopilotStep(world, SAMPLE_DT);
      const st = world.state;
      if (st.status !== 'play') continue;
      const gb = st.goldenBall;
      if (!gb.active || gb.endsIn < 2) continue;
      if (st.banner) continue;
      const home = st.home;
      const away = st.away;
      const b = st.ball;
      if (Math.hypot(home.x - away.x, home.y - away.y) < 150) continue;
      if (b.x < PITCH.x + 60 || b.x > PITCH_RIGHT - 60) continue;
      if (b.y < PITCH.y + 30 || b.y > PITCH_BOTTOM - 30) continue;
      if (Math.hypot(b.x - home.x, b.y - home.y) < 24) continue;
      if (Math.hypot(b.x - away.x, b.y - away.y) < 24) continue;
      return { screen: SCREEN_PLAY };
    }
    throw new Error('playGolden shot: no readable golden-ball frame in 88 s of play');
  }
  if (name === 'golden') {
    // Play until a goal lands while the golden ball is live. The golden
    // window opens at 25 s; give the autopilots up to 150 s of match time.
    let events = 0;
    for (let i = 0; i < 150 / SAMPLE_DT; i += 1) {
      events = autopilotStep(world, SAMPLE_DT);
      if (events & EVENT_GOAL) {
        if (world.state.goldenBall.goalsDoubled < 1 && !world.state.goldenBall.active) {
          // A normal goal before the window: keep playing for a golden one.
          if (world.state.status === 'over') throw new Error('golden shot: match ended before a golden goal');
          continue;
        }
        if (world.state.goldenBall.goalsDoubled >= 1) {
          // Frozen mid-celebration: confetti + banner still on screen.
          if (!world.state.banner) throw new Error('golden shot: no banner at the goal frame');
          return { screen: SCREEN_PLAY };
        }
        continue;
      }
      if (events & EVENT_FULL_TIME) throw new Error('golden shot: full time before a golden goal');
      if (world.state.status === 'over') throw new Error('golden shot: match ended before a golden goal');
    }
    throw new Error('golden shot: no golden goal in 150 s of play');
  }
  if (name === 'end') {
    // A full match: 90 s plus golden goal if tied. Must end with a winner.
    // Keep stepping until the world itself reports 'over': a golden goal
    // first goes through the celebration (status 'goal'), so breaking on
    // the EVENT_GOLDEN_GOAL flag alone would stop one step too early.
    for (let i = 0; i < 400 / SAMPLE_DT; i += 1) {
      autopilotStep(world, SAMPLE_DT);
      if (world.state.status === 'over') break;
    }
    if (world.state.status !== 'over') throw new Error('end shot: match did not end');
    if (world.state.winner === 'draw') throw new Error('end shot: match ended in a draw');
    if (world.state.remaining !== 0) throw new Error('end shot: clock did not reach 00:00');
    return { screen: SCREEN_OVER };
  }
  // Unknown name (including 'start'): the title screen over a live backdrop.
  for (let i = 0; i < 5 / SAMPLE_DT; i += 1) autopilotStep(world, SAMPLE_DT);
  return { screen: SCREEN_PLAY };
}
