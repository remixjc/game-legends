import rigs from './motion-parts.json' with { type: 'json' };
import { clamp } from './world.js';

const TAU = Math.PI * 2;
export const FALL_TIME = .62;
export const CORPSE_TIME = 5.5;
export const HURT_TIME = .24;

export function turnFacing(actor, x, y) {
  if (Math.hypot(x, y) < .5) return;
  // North, north-east, east, south-east, south, south-west, west, north-west.
  actor.facing = (Math.round(Math.atan2(x, -y * 1.24) * 8 / TAU) + 8) % 8;
  if (Math.abs(x) > .5) actor.face = x < 0 ? -1 : 1;
}

export function attackTiming(kind) {
  switch (kind) {
    case 'strike': return { impact: .175, length: .49, recovery: .32, freeze: .045 };
    case 'cleave': return { impact: .255, length: .68, recovery: .47, freeze: .065 };
    case 'dash': return { impact: .16, length: .45, recovery: .32, freeze: .045 };
    case 'slam': return { impact: .85, length: 1.17, recovery: 1.05, freeze: 0 };
    case 'heal':
    case 'shield': return { impact: .23, length: .53, recovery: .35, freeze: 0 };
    default: return { impact: .205, length: .49, recovery: .34, freeze: 0 };
  }
}

export function startMotion(actor, kind, time) {
  const variation = kind === 'strike' ? ((actor.swingSide ?? 0) + 1) % 2 : 0;
  actor.swingSide = variation;
  actor.animation = { ...attackTiming(kind), kind, start: time, variation };
  actor.moving = false;
  actor.pace = 0;
  return actor.animation;
}

const ease = f => f * f * (3 - 2 * f);
const mix = (a, b, f) => a + (b - a) * f;
function blendPose(start, end, fraction) {
  const pose = { ...start };
  for (const key in pose) if (!(key in end)) pose[key] *= 1 - fraction;
  for (const key in end) pose[key] = mix(start[key] ?? 0, end[key], fraction);
  return pose;
}

function poseKeys(frames, progress) {
  const next = frames.findIndex(frame => progress <= frame[0]);
  if (next < 0) return frames.at(-1)[1];
  if (next === 0) return frames[0][1];
  const [from, start] = frames[next - 1], [to, end] = frames[next];
  return blendPose(start, end, ease(clamp((progress - from) / (to - from), 0, 1)));
}

const fall = [
  [0, {}], [.23, { y: .13, lean: -.22, rArm: .71, lArm: -.56, rLeg: -.36, lLeg: .42, rLegBend: -.42, lLegBend: -.51, head: -.23 }],
  [.62, { x: .10, y: .20, lean: .87, rArm: 1.26, rArmBend: -.35, lArm: -.87, rLeg: -.84, lLeg: .51, rLegBend: -.54, lLegBend: -.31, head: .24 }],
  [1, { x: .19, y: .045, lean: 1.40, rArm: .91, lArm: -.54, rLeg: -.24, lLeg: .23, rLegBend: -.12, lLegBend: -.27, head: .17, drape: -.63 }],
];
const beastFall = [
  [0, {}], [.23, { y: .08, lean: -.14, rFore: -.66, rHind: .4, head: .30 }],
  [.66, { x: .13, y: .17, flatten: .19, lean: .42, lFore: -.8, rFore: -.95, lHind: .54, rHind: .7, head: -.32 }],
  [1, { x: .15, y: .064, flatten: .39, lean: .22, lFore: -1.25, rFore: -.95, lHind: .94, rHind: .86, head: -.25, tail: -.54 }],
];
const hit = [
  [0, { lean: .07 }], [.19, { y: .064, lean: .35, head: .39, rArm: -.52, lArm: .57,
    lLeg: -.17, rLeg: .26, lLegBend: -.43, rLegBend: -.22, drape: -.34, rFore: .63,
    lFore: -.45, lHind: -.36, tail: .41 }],
  [.59, { y: .032, lean: .18, head: .14, rArm: -.25, rLeg: .12, drape: -.13 }], [1, {}],
];
const swing = [
  [0, {}],
  [.34, { x: .048, lean: .125, y: .023, rArm: -.73, rArmBend: -.37, lArm: .26,
    rLeg: -.12, lLeg: .12, lLegBend: -.15, weapon: -.3, drape: .12, head: -.08 }],
  [.50, { x: -.105, y: .041, lean: -.23, rArm: 1.60, rArmBend: .18, lArm: -.72,
    rLeg: .20, lLeg: -.25, lLegBend: -.22, weapon: .54, drape: -.09, head: .08 }],
  [.68, { x: -.087, y: .045, lean: -.15, rArm: 1.83, lArm: -.48, rLeg: .21, lLeg: -.18, weapon: .61, drape: -.23 }],
  [1, {}],
];
const backhand = [
  [0, {}],
  [.35, { x: .026, lean: .06, y: .035, rArm: 1.40, rArmBend: -.60, lArm: -.36,
    rLeg: -.15, lLeg: .19, weapon: .58, drape: -.13, head: -.06 }],
  [.50, { x: -.106, y: .035, lean: -.18, rArm: .62, rArmBend: .21, lArm: .53,
    rLeg: .23, lLeg: -.24, weapon: -.61, drape: .07, head: .09 }],
  [.71, { x: -.061, lean: -.11, rArm: .35, rArmBend: .16, lArm: .31, rLeg: .18, lLeg: -.15, weapon: -.82, drape: .22 }],
  [1, {}],
];
const heavySlash = [
  [0, {}],
  [.38, { x: .064, y: .062, lean: .24, rArm: -.85, rArmBend: -.77, lArm: -.27,
    rLeg: -.26, lLeg: .18, lLegBend: -.22, weapon: -.52, drape: .22, head: -.15 }],
  [.50, { x: -.139, y: .072, lean: -.31, rArm: 1.5, rArmBend: .24, lArm: -.91,
    rLeg: .26, lLeg: -.39, lLegBend: -.19, weapon: .47, drape: -.17, head: .16 }],
  [.70, { x: -.082, y: .06, lean: -.19, rArm: 1.86, rArmBend: .11, lArm: -.49,
    rLeg: .18, lLeg: -.25, weapon: .72, drape: -.36 }],
  [1, {}],
];
const cast = [
  [0, {}], [.26, { lean: .08, y: -.025, rArm: -.73, rArmBend: -.40, lArm: .73, lArmBend: .24, weapon: -.34, head: -.12, drape: .13 }],
  [.49, { x: -.055, lean: -.13, y: .027, rArm: 1.05, rArmBend: .15, lArm: 1.28, lArmBend: -.29, weapon: .57, head: .17, rLeg: -.15, drape: -.17 }],
  [.76, { x: -.01, lean: .02, rArm: .48, lArm: .64, weapon: .22, drape: .09 }],
  [1, {}],
];
const lunge = [
  [0, {}], [.28, { x: .10, y: .06, lean: -.11, head: -.27, tail: .38, lFore: -.41, rFore: -.37, rHind: .35 }],
  [.52, { x: -.20, y: -.14, lean: .19, head: .34, tail: -.51, lFore: .68, rFore: 1.0, lHind: -.63, rHind: -.58 }],
  [.73, { x: -.08, y: .03, lean: -.08, head: .24, tail: -.25, lFore: .41, rFore: .29, rHind: -.36 }],
  [1, {}],
];

function legStep(phase, length) {
  // The foot travels backwards during stance, then lifts and arcs forward.
  const stance = .62;
  const lift = phase > stance ? Math.sin(Math.PI * (phase - stance) / (1 - stance)) : 0;
  const stride = phase < stance ? 1 - 2 * phase / stance : mix(-1, 1, ease((phase - stance) / (1 - stance)));
  return { sweep: stride * length, lift };
}

export function motionPose(actor, time, beast = false) {
  if (actor.deathAt != null) return poseKeys(beast ? beastFall : fall, clamp((time - actor.deathAt) / FALL_TIME, 0, 1));
  const hurt = time - (actor.lastHit ?? -5);
  if (hurt >= 0 && hurt < HURT_TIME && actor.recoil) return poseKeys(hit, hurt / HURT_TIME);
  const action = actor.animation;
  if (action) {
    const relative = Math.max(0, time - action.start);
    const freeze = action.landed && relative > action.impact ? action.freeze : 0;
    const played = freeze ? Math.max(action.impact, relative - freeze) : relative;
    if (played < action.length) {
      const progress = played < action.impact ? .50 * played / action.impact
        : .50 + .50 * (played - action.impact) / (action.length - action.impact);
      const poses = beast ? lunge : action.kind === 'strike' ? (action.variation === 0 ? backhand : swing)
        : ['cleave', 'dash', 'slam'].includes(action.kind) ? heavySlash : cast;
      const posed = poseKeys(poses, progress);
      if (!actor.moving || played <= action.recovery) return posed;
      return blendPose(posed, gaitPose(actor, time), ease(clamp((played - action.recovery) / .15, 0, 1)));
    }
  }
  return gaitPose(actor, time);
}

function gaitPose(actor, time) {
  const breathe = Math.sin(time * 2.5 + (actor.homeX ?? 0));
  const rest = { y: breathe * .0035, drape: breathe * .028, head: breathe * .014, tail: breathe * .10, rArm: breathe * .021 };
  const gait = actor.gait ?? (actor.moving ? 1 : 0);
  if (gait < .025) return rest;
  const run = actor.runBlend ?? Number(!!actor.running);
  const offset = (actor.homeX ?? 0) / 131;
  const phase = ((actor.walkPhase ?? (actor.stride ?? 0) / 91) + offset) % 1;
  const left = legStep((phase + .5) % 1, mix(.30, .50, run));
  const right = legStep(phase, mix(.30, .50, run));
  const turn = Math.sin(phase * TAU);
  return blendPose(rest, {
    y: -.013 * Math.abs(turn) - .021 * run * Math.max(left.lift, right.lift),
    x: turn * .013, lean: -.018 - run * .075 - turn * .028,
    rLeg: right.sweep, lLeg: left.sweep,
    rLegY: -.045 * right.lift, lLegY: -.045 * left.lift,
    rLegBend: -right.lift * mix(.66, .94, run), lLegBend: -left.lift * mix(.66, .94, run),
    rArm: -right.sweep * .53, lArm: -left.sweep * .57,
    rArmBend: -.067 + right.lift * .23, lArmBend: .09 - left.lift * .21,
    head: turn * .026, drape: Math.sin(phase * TAU - .71) * (.13 + run * .09), weapon: turn * .055,
    rFore: right.sweep, lFore: left.sweep, rHind: -right.sweep * .92, lHind: -left.sweep * .92,
    rForeY: -.038 * right.lift, lForeY: -.038 * left.lift,
    rHindY: -.032 * left.lift, lHindY: -.032 * right.lift, tail: turn * .15,
  }, gait);
}

export function stepGait(actor, dt) {
  const active = Number(!!actor.moving);
  const run = Number(!!actor.running);
  actor.gait = mix(actor.gait ?? 0, active, 1 - Math.exp(-dt * (active ? 17 : 15)));
  actor.runBlend = mix(actor.runBlend ?? 0, run, 1 - Math.exp(-dt * 12));
  const stride = actor.stride ?? 0;
  const increment = Math.max(0, stride - (actor.lastStride ?? stride));
  actor.lastStride = stride;
  actor.walkPhase = ((actor.walkPhase ?? 0) + increment / mix(92, 126, actor.runBlend)) % 1;
}

function heldItem(ctx, atlas, weapon, x, y) {
  const [tx, ty, tw, th, ox, oy, width, height, length] = weapon.data;
  const scale = weapon.length / length;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(weapon.angle);
  ctx.drawImage(atlas, tx, ty, tw, th, ox * scale, oy * scale, width * scale, height * scale);
  ctx.restore();
}

function piece(ctx, atlas, data, degrees = 0, shift = 0, weapon, bend = 0) {
  if (!data) return;
  const [left, top, width, height, x, y, drawWidth, drawHeight, px, py, handX, handY] = data;
  const drawableItem = weapon && handX !== undefined;
  ctx.save();
  ctx.translate(px, py + shift);
  ctx.rotate(degrees);
  if (Math.abs(bend) > .01) {
    const split = Math.round(height * .57);
    const jointY = y + split * drawHeight / height;
    const topHeight = split * drawHeight / height;
    const jointX = drawableItem ? handX * .45 : x + drawWidth * .57;
    const gripOnForearm = drawableItem && handY >= jointY;
    if (drawableItem && !gripOnForearm) heldItem(ctx, atlas, weapon, handX, handY);
    ctx.save();
    ctx.translate(jointX, jointY);
    ctx.rotate(bend);
    if (gripOnForearm) heldItem(ctx, atlas, weapon, handX - jointX, handY - jointY);
    ctx.drawImage(atlas, left, top + split - 2, width, height - split + 2,
      x - jointX, -2 * drawHeight / height, drawWidth, drawHeight - topHeight + 2 * drawHeight / height);
    ctx.restore();
    ctx.drawImage(atlas, left, top, width, split + 2, x, y, drawWidth, topHeight + 2 * drawHeight / height);
  } else {
    if (drawableItem) heldItem(ctx, atlas, weapon, handX, handY);
    ctx.drawImage(atlas, left, top, width, height, x, y, drawWidth, drawHeight);
  }
  ctx.restore();
}

export function drawRig(ctx, image, name, actor, time, height) {
  const rig = rigs[name];
  if (!rig || !image?.complete || !image.naturalWidth) return;
  const facing = actor.facing ?? (actor.face < 0 ? 6 : 2);
  const view = rig.beast ?? (facing === 0 || facing === 1 || facing === 7 ? rig.back : facing === 3 || facing === 4 || facing === 5 ? rig.front : rig.side) ?? rig.side;
  const mirrored = facing > 0 && facing < 4;
  const oblique = rig.front && (facing % 2 === 1) ? .88 : 1;
  const pose = motionPose(actor, time, !!rig.beast);
  const unit = view.height;
  const parts = view.parts;
  const weapon = rig.weapon && {
    data: rig.weapon, length: unit * (name === 'mage' ? .77 : .65),
    angle: (name === 'mage' ? .27 : 2.36) + (pose.weapon ?? 0),
  };
  ctx.scale(height / unit * oblique * (mirrored ? -1 : 1), height / unit);
  ctx.translate((pose.x ?? 0) * unit, (pose.y ?? 0) * unit);
  ctx.rotate(pose.lean ?? 0);
  if (pose.flatten) ctx.scale(1.06, 1 - pose.flatten);
  if (rig.beast) {
    for (const name of ['tail', 'lHind', 'lFore', 'rHind', 'rFore', 'body', 'head']) piece(ctx, image, parts[name], pose[name], (pose[name + 'Y'] ?? 0) * unit);
    return;
  }
  for (const name of ['drape', 'lLeg', 'rLeg', 'body', 'banner', 'lArm', 'rArm', 'head']) {
    piece(ctx, image, parts[name], pose[name], (pose[name + 'Y'] ?? 0) * unit, weapon, pose[name + 'Bend']);
  }
}
