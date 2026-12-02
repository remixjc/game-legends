import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { distance, zones } from '../src/world.js';
import { planWalk, lineOfTravel, standable } from '../src/navigation.js';
import { attackTiming, motionPose, startMotion, turnFacing } from '../src/motion.js';
import { dropSources, enemyLoot } from '../src/loot.js';
import { attackRoll, cleanItem, cleanLoadout, createItem, equipment, restoreEquipment } from '../src/equipment.js';

function advance(game, seconds, direction) {
  for (let time = 0; time < seconds; time += .025) game.tick(.025, direction);
}

test('an AI opponent can be defeated, looted, and counted toward a bounty', () => {
  const game = new Game({}, () => .5);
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
  const item = game.player.bag[0];
  assert.equal(item.base, 'old-gauntlet');
  assert.equal(game.equip(item.id), false);
  advance(game, 3);
  assert(game.equip(item.id));
  assert.equal(game.player.equipped.armor, item.id);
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
  assert.deepEqual(game.player.equipped, { weapon: null, armor: null, jewelry: null });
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
  assert.equal(equipment[game.drops[0].item.base].tier, 'relic');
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
  assert.equal(resumed.loadout[0].base, 'bone-bracer');
  assert.equal(resumed.player.equipped.armor, game.player.equipped.armor);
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
  assert.equal(game.player.bag.length, 0);
  assert(game.drops.some(drop => drop.item?.base === 'bronze-charm'));
  game.respawn();
  assert.equal(game.zone, 'prison');
  game.release();
  game.enter('plaza');
  assert(game.drops.some(drop => drop.item?.base === 'bronze-charm'));
});

test('loot tables keep coins and potions separate and a dry streak awards equipment', () => {
  const dry = { field: 0, tomb: 0 };
  const boar = { gold: 16, loot: 'boar' };
  for (let i = 0; i < 4; i++) {
    const [drop] = enemyLoot(boar, dry, () => .9);
    assert.equal(drop.item, undefined);
  }
  const haul = enemyLoot(boar, dry, () => .9);
  assert.equal(haul[0].item.base, 'hide-coat');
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


test('legacy equipment retains its attack values, slot, and item identity after saving', () => {
  const first = new Game({ bag: [0, 1, 2, 3, 4, 3], equipped: 2 });
  assert.equal(first.player.bag.length, 5);
  assert.equal(first.loadout[0].base, 'ember-ring');
  assert.equal(first.bonuses.attack, 15);
  const next = new Game(JSON.parse(JSON.stringify(first.snapshot())));
  assert.deepEqual(next.player.bag, first.player.bag);
  assert.deepEqual(next.player.equipped, first.player.equipped);
});

test('three slots contribute to battle stats, switching never refills HP, and duplicates stay distinct', () => {
  const blade = createItem('rust-edge', () => .2);
  const armor = createItem('hide-coat', () => 0);
  const ring = createItem('amber-band', () => 0);
  const otherRing = createItem('amber-band', () => .89);
  const game = new Game({ bag: [blade, armor, ring] }, () => 0);
  assert(game.equip(blade.id));
  assert(game.equip(armor.id));
  assert(game.equip(ring.id));
  assert.equal(game.player.hp, game.role.hp);
  assert(game.maxHp > game.role.hp);
  assert(game.bonuses.defense >= 6);
  assert(game.bonuses.crit > 6);
  assert.equal(attackRoll({ damage: 20 }, 1, game.bonuses, false, () => 0).critical, true);
  const before = game.player.hp;
  assert(game.enter('field'));
  game.takeDamage(20, { name: '野猫' });
  assert.equal(game.player.hp, before - 20 + game.bonuses.defense);
  assert(!game.equip(armor.id));
  game.scatter(game.player, [{ item: otherRing }]);
  game.collect(game.drops[0]);
  assert.equal(game.player.bag.filter(item => item.base === 'amber-band').length, 2);
});

test('ordinary drops can roll two valid affixes and elite and boss sources have separate pools', () => {
  const ordinary = enemyLoot({ loot: 'straw', gold: 9 }, { field: 0 }, () => 0)[0].item;
  assert.equal(ordinary.base, 'rust-edge');
  assert.equal(ordinary.affixes.length, 2);
  assert.deepEqual(cleanItem(ordinary), ordinary);
  assert.equal(cleanItem({ ...ordinary, affixes: [{ stat: 'attack', value: 300 }] }), null);
  const extra = createItem('bone-edge', () => 0);
  assert.deepEqual(cleanLoadout([ordinary, extra]), [ordinary]);
  const elite = new Set(dropSources.find(source => source.key === 'elite').items);
  const boss = new Set(dropSources.find(source => source.key === 'boss').items);
  for (const roll of [0, .4, .99]) {
    assert(elite.has(enemyLoot({ loot: 'elite', gold: 52 }, {}, () => roll)[0].item.base));
    assert(boss.has(enemyLoot({ boss: true, gold: 90 }, {}, () => roll)[0].item.base));
  }
  assert([...elite].every(base => !boss.has(base)));
});

test('red death can select each worn slot and drops the original item while sparing the backpack', () => {
  const weapon = createItem('rust-edge', () => 0);
  const armor = createItem('hide-coat', () => 0);
  const jewelry = createItem('amber-band', () => 0);
  const spare = createItem('amber-band', () => .4);
  const equipped = { weapon: weapon.id, armor: armor.id, jewelry: jewelry.id };
  for (const [index, slot] of Object.keys(equipped).entries()) {
    const game = new Game({ heat: 75, bag: [weapon, armor, jewelry, spare], equipped }, () => (index + .5) / 3);
    let transferred, saved;
    game.friend = { name: '好友', pk: true, remote: true };
    game.friendFall = drop => { transferred = drop; };
    game.onInventoryChange = () => { saved = game.snapshot(); };
    game.takeDamage(9999, game.friend);
    const item = [weapon, armor, jewelry][index];
    assert.deepEqual(transferred, { item });
    assert.equal(saved.equipped[slot], null);
    assert.equal(saved.jailed, true);
    assert(!saved.bag.some(other => other.id === item.id));
    assert(saved.bag.some(other => other.id === spare.id));
  }
});

test('selling at camp keeps gear in use and removes only the chosen spare', () => {
  const items = restoreEquipment({ bag: [0, 1], equipped: 1 });
  const game = new Game(items);
  const [spare, current] = game.player.bag;
  assert(!game.sell(spare.id));
  game.enter('village');
  assert(!game.sell(current.id));
  assert(game.sell(spare.id));
  assert.deepEqual(game.player.bag, [current]);
  assert.equal(game.player.gold, 49);
});
