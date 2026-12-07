// The away player (Macan Jalanan, blue #9) — a 5-state AI, one state at a
// time, chosen from who has the ball and where it is:
//   kickoff — walk to the kickoff spot and wait for the whistle
//   chase   — run at the ball when nobody owns it and it is closer to us
//   attack  — dribble up the pitch, then shoot inside shoot range
//   defend  — stand between the ball and our own goal
//   guard   — hug the goal line when the ball is close to our goal
// The AI gets faster every time the player scores (AI.speedPerConcededGoal),
// so a lead never feels safe. It kicks with the same rules as the player
// (range, cooldown, power by distance), never by teleporting the ball.

import { AI, GOAL, GOAL_CENTRE_Y, KICK, PITCH, PITCH_RIGHT } from './config.js';

export const AI_KICKOFF = 'kickoff';
export const AI_CHASE = 'chase';
export const AI_ATTACK = 'attack';
export const AI_DEFEND = 'defend';
export const AI_GUARD = 'guard';

/** All five states, in the order the AI can enter them during a match. */
export const AI_STATE_NAMES = [AI_KICKOFF, AI_CHASE, AI_ATTACK, AI_DEFEND, AI_GUARD];

/** Our goal is the RIGHT one (x 936); the player's goal is the LEFT one. */
const OUR_GOAL_X = PITCH_RIGHT;
const THEIR_GOAL_X = PITCH.x;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Decide the AI's move for one step. Returns {x, y} (normalised direction),
 * `kick` (true to strike the ball now) and `kickAngle`/`kickPower` for it.
 * `ctx` carries the world: ball, players, scores, status, timers.
 */
export function decideAi(ai, ctx) {
  const { ball, player, scores, status } = ctx;
  const speed = Math.min(AI.maxSpeed, AI.baseSpeed + AI.speedPerConcededGoal * scores.home);
  ai.speed = speed;

  if (status !== 'play') {
    ai.state = AI_KICKOFF;
    const home = ai.kickoffSpot;
    const d = dist(ai.x, ai.y, home.x, home.y);
    if (d < 6) return { x: 0, y: 0, kick: false };
    return { x: (home.x - ai.x) / d, y: (home.y - ai.y) / d, kick: false };
  }

  const ballToOurGoal = dist(ball.x, ball.y, OUR_GOAL_X, GOAL_CENTRE_Y);
  const ballToTheirGoal = dist(ball.x, ball.y, THEIR_GOAL_X, GOAL_CENTRE_Y);
  const aiToBall = dist(ai.x, ai.y, ball.x, ball.y);
  const playerToBall = dist(player.x, player.y, ball.x, ball.y);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const ballComingToUs = ball.vx > 60 && ball.x > PITCH.x + PITCH.width * 0.55;

  // --- pick the state -------------------------------------------------------
  if (ballToOurGoal < 170 || ballComingToUs) ai.state = AI_GUARD;
  else if (aiToBall < 26 && ballSpeed < 320) ai.state = AI_ATTACK;
  else if (aiToBall < playerToBall * 1.15 && ballToTheirGoal > 200) ai.state = AI_CHASE;
  else if (ball.x > PITCH.x + PITCH.width * 0.5) ai.state = AI_DEFEND;
  else ai.state = AI_CHASE;

  // --- act on the state -----------------------------------------------------
  let tx = ball.x;
  let ty = ball.y;
  if (ai.state === AI_GUARD) {
    // Stand a step off our goal line, tracking the ball's height.
    tx = OUR_GOAL_X - 34;
    ty = GOAL_CENTRE_Y + (ball.y - GOAL_CENTRE_Y) * 0.55;
  } else if (ai.state === AI_DEFEND) {
    // Halfway between the ball and our goal, shading the shooting lane.
    tx = ball.x + (OUR_GOAL_X - ball.x) * 0.45;
    ty = ball.y + (GOAL_CENTRE_Y - ball.y) * 0.45;
  } else if (ai.state === AI_ATTACK) {
    // Dribble toward their goal; shoot once inside range with a lane.
    tx = THEIR_GOAL_X;
    ty = GOAL_CENTRE_Y + (ball.y - GOAL_CENTRE_Y) * 0.25;
  }
  // CHASE just runs at the ball (tx, ty already the ball).

  const dx = tx - ai.x;
  const dy = ty - ai.y;
  const d = Math.hypot(dx, dy);
  const move = d < 4 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };

  // Kick: when the ball is in range and the cooldown allows it.
  let kick = false;
  let kickAngle = 0;
  let kickPower = KICK.minPower;
  // A goalkeeper sprints back to his line: recovery speed, not a jog.
  const sprint = ai.state === AI_GUARD;
  if (aiToBall <= KICK.range && ai.kickCooldown <= 0) {
    if (ai.state === AI_ATTACK && ballToTheirGoal < AI.shootRange) {
      // Shoot at the far post the player is not covering.
      const aimY = player.y > GOAL_CENTRE_Y ? GOAL.mouthTop + 14 : GOAL.mouthBottom - 14;
      kickAngle = Math.atan2(aimY - ball.y, THEIR_GOAL_X - ball.x);
      kickPower = Math.min(KICK.maxPower, 560 + ballToTheirGoal * 0.4);
      kick = true;
    } else if (ai.state === AI_GUARD || ai.state === AI_DEFEND) {
      // Clear it up the pitch, away from our goal.
      kickAngle = Math.atan2(GOAL_CENTRE_Y - ball.y, THEIR_GOAL_X - ball.x) + (ball.y > GOAL_CENTRE_Y ? -0.35 : 0.35);
      kickPower = 520;
      kick = true;
    } else if (ai.state === AI_CHASE && ballToTheirGoal < 420) {
      // A hopeful long shot when the lane opens up.
      kickAngle = Math.atan2(GOAL_CENTRE_Y - ball.y, THEIR_GOAL_X - ball.x);
      kickPower = 640;
      kick = true;
    }
  }
  return { ...move, kick, kickAngle, kickPower, sprint };
}

/** A simple autopilot for the PLAYER side, used only by staged ?shot scenes. */
export function decidePlayerAutopilot(player, ctx) {
  const { ball, ai } = ctx;
  const theirGoalX = PITCH_RIGHT;
  const dBall = dist(player.x, player.y, ball.x, ball.y);
  const dAi = dist(ai.x, ai.y, ball.x, ball.y);
  let tx = ball.x;
  let ty = ball.y;
  if (dBall < 26 && Math.hypot(ball.vx, ball.vy) < 320) {
    tx = theirGoalX;
    ty = GOAL_CENTRE_Y;
  } else if (dBall > dAi * 1.2) {
    // The AI owns it: get goalside, between the ball and our goal.
    tx = ball.x + (PITCH.x - ball.x) * 0.4;
    ty = ball.y + (GOAL_CENTRE_Y - ball.y) * 0.4;
  }
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  const move = d < 4 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };
  let kick = false;
  let kickAngle = 0;
  let kickPower = KICK.minPower;
  if (dBall <= KICK.range && player.kickCooldown <= 0) {
    const toGoal = dist(ball.x, ball.y, theirGoalX, GOAL_CENTRE_Y);
    if (toGoal < 220) {
      // Shoot at the far post the keeper is not covering, with a little
      // human error so not every chance is a goal.
      const aimY = ai.y > GOAL_CENTRE_Y ? GOAL.mouthTop + 14 : GOAL.mouthBottom - 14;
      kickAngle = Math.atan2(aimY - ball.y, theirGoalX - ball.x) + (Math.random() - 0.5) * 0.12;
      kickPower = Math.min(KICK.maxPower, 560 + toGoal * 0.4);
      kick = true;
    } else {
      // Too far to shoot: nudge the ball forward as a dribble push, not a
      // shot — a 300-power touch does not count as a shot on target.
      kickAngle = Math.atan2(GOAL_CENTRE_Y - ball.y, theirGoalX - ball.x);
      kickPower = 300;
      kick = true;
    }
  }
  return { ...move, kick, kickAngle, kickPower };
}
