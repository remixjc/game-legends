import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { distance, zones } from '../src/world.js';
import { planWalk, lineOfTravel, standable } from '../src/navigation.js';
import { attackTiming, motionPose, startMotion, turnFacing } from '../src/motion.js';
import { enemyLoot } from '../src/loot.js';

function advance(game, seconds, direction) {
  for (let time = 0; time < seconds; time += .025) game.tick(.025, direction);
}

test('an AI opponent can be defeated, looted, and counted toward a bounty', () => {
  const game = new Game();
  const opponent = game.nearest()[0];
  game.select(opponent);
  assert.equal(game.cast(1), true);
  assert.equal(game.status, '白名');
  assert.equal(game.cast(2), true);
  advance(game, .28);
  assert.equal(game.status, '黄名');
  advance(game, 3.15);
  assert.equal(opponent.alive, false);
  assert.equal(game.status, '红名');
  assert.equal(game.player.counts.pk, 1);
  game.pickNearby();
  advance(game, .65);
  assert.deepEqual(game.player.bag, [0]);
  assert(game.equip(0));
  const gold = game.player.gold;
  assert(game.claim('pk'));
  assert.equal(game.player.gold, gold + 55);
  assert.equal(game.claim('pk'), false);
});

test('a red-name death loses equipment and restores the prison state after reload', () => {
  const game = new Game({ heat: 64, bag: [0], equipped: 0 });
  game.takeDamage(game.maxHp, { name: '赤刀客' });
  assert(game.player.dead);
  assert.deepEqual(game.player.bag, []);
  assert.equal(game.player.equipped, null);
  game.respawn();
  assert.equal(game.zone, 'prison');
  assert.equal(game.enter('plaza'), false);
  const resumed = new Game(game.snapshot());
  assert.equal(resumed.zone, 'prison');
  assert.equal(resumed.status, '红名');
  for (const guard of resumed.enemies) resumed.hitEnemy(guard, guard.hp);
  assert.equal(resumed.zone, 'prison');
  advance(resumed, .90);
  assert.equal(resumed.zone, 'village');
  assert.equal(resumed.player.heat, 0);
});

test('prison time expires and wipes heat without combat', () => {
  const game = new Game({ heat: 112, jailed: true });
  advance(game, 38);
  assert.equal(game.zone, 'village');
  assert.equal(game.player.heat, 0);
});

test('the boss telegraphs attacks, drops rare gear, and earns bounty credit', () => {
  const game = new Game();
  game.enter('den');
  const boss = game.enemies.find(enemy => enemy.boss);
  advance(game, 3.2);
  assert(boss.windup);
  game.hitEnemy(boss, boss.hp);
  assert.equal(game.player.counts.boss, 1);
  assert.equal(game.drops[0].item, 2);
  assert.equal(boss.windup, null);
});

test('potions, training stats, and equipment survive a browser reload', () => {
  const game = new Game({ gold: 60, bag: [0, 1], equipped: 1 });
  game.enter('village');
  assert(game.buy('mana'));
  assert(game.pickClass('mage'));
  assert(game.enter('field'));
  game.takeDamage(42, { name: '野猫' });
  assert.equal(game.enter('village'), false);
  assert(game.use('potion'));
  const resumed = new Game(game.snapshot());
  assert.equal(resumed.player.potion, 4);
  assert.equal(resumed.player.mana, 4);
  assert.equal(resumed.player.gold, 50);
  assert.equal(resumed.player.equipped, 1);
  assert.equal(resumed.role.name, '法师');
});

test('held movement approaches walking speed and remains in a map’s bounds', () => {
  const game = new Game();
  const start = { ...game.player };
  advance(game, .5, { x: 1, y: 0 });
  assert(distance(start, game.player) > game.role.speed * .45);
  assert(distance(start, game.player) < game.role.speed * .5);
  advance(game, 20, { x: 1, y: 0 });
  assert(standable(zones.plaza, game.player));
  assert(game.player.x > 808 && game.player.x < 1357);
});


test('the patrol route goes around solid cover and every segment stays walkable', () => {
  const zone = zones.plaza;
  const origin = { x: 640, y: 455 }, goal = { x: 817, y: 455 };
  assert.equal(lineOfTravel(zone, origin, goal), false);
  const path = planWalk(zone, origin, goal);
  assert(path.length > 1);
  let start = origin;
  for (const step of path) {
    assert(lineOfTravel(zone, start, step));
    start = step;
  }
  assert.deepEqual(start, goal);
});

test('travel walks through physical exits and arrives inside each connected zone', () => {
  const game = new Game();
  assert(game.requestTravel('den'));
  const visited = new Set([game.zone]);
  for (let time = 0; time < 18 && game.zone !== 'den'; time += .025) {
    game.tick(.025);
    visited.add(game.zone);
    assert(standable(zones[game.zone], game.player));
  }
  assert.deepEqual([...visited], ['plaza', 'field', 'tomb', 'den']);
  assert.equal(game.player.dead, false);
});

test('attacks land on their contact frame and can miss after the target steps away', () => {
  const game = new Game();
  const opponent = game.nearest()[0];
  game.select(opponent);
  const health = opponent.hp;
  assert(game.cast(1));
  assert.equal(opponent.hp, health);
  assert.equal(game.player.animation.impact, attackTiming('cleave').impact);
  opponent.x += 125;
  advance(game, .29);
  assert.equal(opponent.hp, health);
  assert(!game.effects.some(effect => effect.kind === 'impact'));
});

test('animation uses opposite stride phases, facing changes, recoil and a persistent final fall', () => {
  const actor = { moving: true, y: 490, walkPhase: .09, face: 1 };
  const gait = motionPose(actor, 1);
  assert(gait.lLeg < 0 && gait.rLeg > .19);
  assert(motionPose({ ...actor, walkPhase: .77 }, 1).rLegBend < -.5);
  const animal = motionPose(actor, 1, true);
  assert(animal.rFore * animal.rHind < 0);
  turnFacing(actor, -20, -20);
  assert.equal(actor.facing, 7);
  startMotion(actor, 'strike', 1);
  assert(motionPose(actor, 1.18).rArm > 1.45);
  const repeat = {};
  startMotion(repeat, 'strike', 1);
  startMotion(repeat, 'strike', 1.6);
  assert(motionPose(repeat, 1.78).rArm < 1);
  actor.lastHit = 1.2;
  actor.recoil = { at: 1.2 };
  assert(motionPose(actor, 1.27).lArm > 0);
  actor.deathAt = 1.5;
  const final = motionPose(actor, 3);
  assert(final.lean > 1);
  assert.deepEqual(final, motionPose(actor, 7));
  assert(motionPose(actor, 3, true).flatten > .3);
});


test('a red bounty is lawful and an attacked player can return fire without accruing crime', () => {
  const game = new Game({}, () => .5);
  const outlaw = game.enemies[1];
  game.hitEnemy(outlaw, outlaw.hp);
  assert.equal(game.player.heat, 0);
  const challenger = game.enemies[0];
  game.takeDamage(8, challenger);
  game.hitEnemy(challenger, challenger.hp);
  assert.equal(game.player.heat, 0);
  assert.equal(game.player.counts.pk, 2);
});

test('a fresh attack starts a PK timer, blocks exits, and charges crime once per fight', () => {
  const game = new Game({}, () => .5);
  const challenger = game.enemies[0];
  game.hitEnemy(challenger, 11);
  game.hitEnemy(challenger, 11);
  assert.equal(game.player.heat, 30);
  assert(game.pvpUntil > game.time);
  assert.equal(game.enter('village', { arrival: 'plaza' }), false);
  game.hitEnemy(challenger, challenger.hp);
  assert.equal(game.player.heat, 66);
  advance(game, 2.6);
  assert(game.enter('village', { arrival: 'plaza' }));
});

test('red death leaves a recoverable item on the map until it expires', () => {
  const game = new Game({ heat: 80, bag: [3], equipped: 3 }, () => .5);
  game.takeDamage(game.maxHp, game.enemies[0]);
  assert(!game.player.bag.includes(3));
  assert(game.drops.some(drop => drop.item === 3));
  game.respawn();
  assert.equal(game.zone, 'prison');
  game.release();
  game.enter('plaza');
  assert(game.drops.some(drop => drop.item === 3));
});

test('loot tables keep coins and potions separate and a dry streak awards equipment', () => {
  const dry = { field: 0, tomb: 0 };
  const boar = { gold: 16, loot: 'boar' };
  for (let i = 0; i < 4; i++) {
    const [drop] = enemyLoot(boar, dry, () => .9);
    assert.equal(drop.item, undefined);
  }
  const haul = enemyLoot(boar, dry, () => .9);
  assert.equal(haul[0].item, 3);
  assert(haul[1].gold >= 16);
  assert.equal(dry.field, 0);
  const elite = enemyLoot({ gold: 52, loot: 'elite' }, dry, () => .15);
  assert.deepEqual(elite.map(drop => Object.keys(drop)[0]), ['item', 'gold', 'supply']);
});

test('potions restore in pulses and the same potion cannot be stacked during its cooldown', () => {
  const game = new Game();
  game.enter('field');
  game.takeDamage(100, { name: '野猫', x: 500, y: 480 });
  assert(game.use('potion'));
  assert.equal(game.player.hp, 120);
  assert.equal(game.use('potion'), false);
  advance(game, .25);
  assert.equal(game.player.hp, 138);
  advance(game, 1.7);
  assert.equal(game.player.hp, 192);
  assert.equal(game.player.potion, 4);
});

test('taking a hit records its direction, adds a spark, and trails the current health', () => {
  const game = new Game();
  game.takeDamage(34, { name: '野猪', x: game.player.x - 10, y: game.player.y }, 'cleave');
  assert.equal(game.player.hp, game.maxHp - 34);
  assert.equal(game.player.hpEcho, game.maxHp);
  assert.equal(game.player.recoil.dx, 1);
  assert(game.effects.some(effect => effect.kind === 'impact' && effect.heavy));
  advance(game, .6);
  assert.equal(game.player.hpEcho, game.player.hp);
});
