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
  if (kind === 'dash') return { impact: .12, length: .39 };
  if (kind === 'strike') return { impact: .14, length: .40 };
  if (kind === 'slam') return { impact: .85, length: 1.14 };
  if (kind === 'heal' || kind === 'shield') return { impact: .23, length: .54 };
  return { impact: .19, length: .49 };
}

function poseKeys(frames, progress) {
  const next = frames.findIndex(frame => progress <= frame[0]);
  if (next < 0) return frames.at(-1)[1];
  if (next === 0) return frames[0][1];
  const [from, start] = frames[next - 1], [to, end] = frames[next];
  const share = clamp((progress - from) / (to - from), 0, 1);
  const keys = new Set([...Object.keys(start), ...Object.keys(end)]);
  return Object.fromEntries([...keys].map(key => [key, (start[key] || 0) * (1 - share) + (end[key] || 0) * share]));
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
  [0, {}], [.28, { x: .13, y: .052, lean: .26, head: .29, rArm: -.48, lArm: .52,
    lLeg: -.20, rLeg: .25, drape: -.30, rFore: .43, lHind: -.31, tail: .31 }],
  [1, {}],
];
const slash = [
  [0, {}], [.21, { x: .05, lean: .16, y: .035, rArm: -.85, rArmBend: -.40, lArm: .35, rLeg: -.28, lLeg: .16, weapon: -.17, drape: .2 }],
  [.46, { x: -.14, y: .055, lean: -.21, rArm: 1.46, rArmBend: .24, lArm: -.88, rLeg: .29, lLeg: -.41, weapon: .55, drape: -.20 }],
  [.73, { x: -.08, lean: -.11, rArm: 1.21, lArm: -.57, rLeg: .19, lLeg: -.16, weapon: .19, drape: -.10 }],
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

export function motionPose(actor, time, beast = false) {
  if (actor.deathAt != null) return poseKeys(beast ? beastFall : fall, clamp((time - actor.deathAt) / FALL_TIME, 0, 1));
  const hurt = time - (actor.lastHit ?? -5);
  const action = actor.animation;
  if (hurt >= 0 && hurt < HURT_TIME && (!action || action.start < actor.lastHit)) return poseKeys(hit, hurt / HURT_TIME);
  if (action && time - action.start < action.length) {
    const relative = Math.max(0, time - action.start);
    // Map the contact keyframe to the moment the combat simulation resolves the hit.
    const progress = relative < action.impact ? .48 * relative / action.impact
      : .48 + .52 * (relative - action.impact) / (action.length - action.impact);
    const frames = beast ? lunge : ['strike', 'dash', 'slam'].includes(action.kind) ? slash : cast;
    return poseKeys(frames, progress);
  }
  if (!actor.moving) {
    const breathe = Math.sin(time * 3 + actor.y * .1);
    return { y: breathe * .008, drape: breathe * .04, head: breathe * .024, tail: breathe * .12, rArm: breathe * .035 };
  }
  const angle = (actor.stride ?? 0) / (actor.running ? 13 : 10) + (actor.homeX ?? 0);
  const cycle = Math.sin(angle), opposite = Math.cos(angle);
  const swing = cycle * (actor.running ? .64 : .40);
  return {
    x: opposite * .017, y: -Math.abs(opposite) * (actor.running ? .061 : .034),
    lean: (actor.running ? -.11 : -.035) + opposite * .035,
    rLeg: swing, lLeg: -swing, rLegY: -Math.max(0, -opposite) * .077, lLegY: -Math.max(0, opposite) * .077,
    rLegBend: -Math.max(0, -opposite) * (actor.running ? .76 : .47),
    lLegBend: -Math.max(0, opposite) * (actor.running ? .76 : .47),
    rArm: -swing * .83, lArm: swing * .83, head: opposite * .05, drape: swing * .38,
    rFore: swing, lFore: -swing, rHind: -swing * .93, lHind: swing * .93, tail: swing * .7,
  };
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
    for (const name of ['tail', 'lHind', 'lFore', 'rHind', 'rFore', 'body', 'head']) piece(ctx, image, parts[name], pose[name]);
    return;
  }
  for (const name of ['drape', 'lLeg', 'rLeg', 'body', 'banner', 'lArm', 'rArm', 'head']) {
    piece(ctx, image, parts[name], pose[name], (pose[name + 'Y'] ?? 0) * unit, weapon, pose[name + 'Bend']);
  }
}
