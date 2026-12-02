import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { distance } from '../src/world.js';

function advance(game, seconds, direction) {
  for (let time = 0; time < seconds; time += .025) game.tick(.025, direction);
}

test('an AI opponent can be defeated, looted, and counted toward a bounty', () => {
  const game = new Game();
  const opponent = game.nearest()[0];
  game.select(opponent);
  assert.equal(game.cast(1), true);
  assert.equal(game.status, '黄名');
  assert.equal(game.cast(2), true);
  advance(game, 1.2);
  assert.equal(opponent.alive, false);
  assert.equal(game.status, '红名');
  assert.equal(game.player.counts.pk, 1);
  game.pickNearby();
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
  assert.equal(resumed.zone, 'village');
  assert.equal(resumed.player.heat, 0);
});

test('prison time expires and wipes heat without combat', () => {
  const game = new Game({ heat: 112, jailed: true });
  advance(game, 25);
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
  assert(Math.abs(distance(start, game.player) - game.role.speed * .5) < 1);
  advance(game, 20, { x: 1, y: 0 });
  assert(game.player.x < 808);
});
