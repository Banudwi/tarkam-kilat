// The ball: ground physics plus a z-axis, so a hard shot RISES — the ball
// grows a little and its shadow shrinks while it is in the air, then lands.
// Trail points are kept for the motion streak a fast ball leaves behind.
// Nothing here knows about screens or drawing; render.js reads this state.

import { BALL, GOAL, PITCH, PITCH_BOTTOM, PITCH_RIGHT } from './config.js';

export function createBall() {
  const state = {
    x: 480, y: 292, z: 0,
    vx: 0, vy: 0, vz: 0,
    spin: 0, // rotation angle for the pentagon pattern
    trail: [], // [{x, y}] recent ground positions, newest last
    golden: false, // the golden ball is live: this ball is worth double
  };

  function reset(x, y) {
    state.x = x;
    state.y = y;
    state.z = 0;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.spin = 0;
    state.trail.length = 0;
  }

  /** Launch the ball: `power` px/s along `angle`, with a lift for hard shots. */
  function kick(angle, power) {
    state.vx = Math.cos(angle) * power;
    state.vy = Math.sin(angle) * power;
    // A shot above KICK.riseAt leaves the ground: vz in px/s, gravity 520 px/s^2.
    state.vz = power > 520 ? 90 + (power - 520) * 0.9 : 0;
    state.trail.length = 0;
  }

  /** One fixed step: friction, z gravity, walls, goal posts, trail. */
  function step(dt) {
    const damp = Math.exp(-BALL.friction * dt);
    state.vx *= damp;
    state.vy *= damp;
    const speed = Math.hypot(state.vx, state.vy);
    if (speed < BALL.stopSpeed && state.z === 0) {
      state.vx = 0;
      state.vy = 0;
    }
    state.x += state.vx * dt;
    state.y += state.vy * dt;
    // z-axis: rise, then gravity pulls the ball back to the grass.
    if (state.z > 0 || state.vz !== 0) {
      state.z += state.vz * dt;
      state.vz -= 520 * dt;
      if (state.z <= 0) {
        state.z = 0;
        state.vz = 0;
      }
    }
    state.spin += speed * dt * 0.045;

    // Top and bottom walls bounce; the goal lines are handled by world.js
    // (a goal, or a post bounce), which runs after this step.
    if (state.y < PITCH.y + BALL.radius) {
      state.y = PITCH.y + BALL.radius;
      state.vy = Math.abs(state.vy) * 0.82;
    } else if (state.y > PITCH_BOTTOM - BALL.radius) {
      state.y = PITCH_BOTTOM - BALL.radius;
      state.vy = -Math.abs(state.vy) * 0.82;
    }
    // Keep the ball inside the goal mouths once it is in the net.
    if (state.x < PITCH.x - GOAL.depth) state.x = PITCH.x - GOAL.depth;
    if (state.x > PITCH_RIGHT + GOAL.depth) state.x = PITCH_RIGHT + GOAL.depth;

    // Trail: record while fast, fade the tail as the ball slows.
    if (speed > 240) {
      state.trail.push({ x: state.x, y: state.y });
      if (state.trail.length > BALL.maxTrail) state.trail.shift();
    } else if (state.trail.length > 0) {
      state.trail.shift();
    }
  }

  /** True when the ball's centre has crossed a goal line inside the mouth. */
  function goalSide() {
    if (state.x <= PITCH.x && state.y > GOAL.mouthTop && state.y < GOAL.mouthBottom) return 'away';
    if (state.x >= PITCH_RIGHT && state.y > GOAL.mouthTop && state.y < GOAL.mouthBottom) return 'home';
    return null;
  }

  /** Bounce off a post when the ball crosses a goal line outside the mouth. */
  function bounceOffPosts() {
    if (state.x <= PITCH.x && (state.y <= GOAL.mouthTop || state.y >= GOAL.mouthBottom)) {
      state.x = PITCH.x + BALL.radius;
      state.vx = Math.abs(state.vx) * 0.8;
      return true;
    }
    if (state.x >= PITCH_RIGHT && (state.y <= GOAL.mouthTop || state.y >= GOAL.mouthBottom)) {
      state.x = PITCH_RIGHT - BALL.radius;
      state.vx = -Math.abs(state.vx) * 0.8;
      return true;
    }
    return false;
  }

  /** Current ground speed in px/s (used for the trail and the save check). */
  function speed() {
    return Math.hypot(state.vx, state.vy);
  }

  return { state, reset, kick, step, goalSide, bounceOffPosts, speed };
}
