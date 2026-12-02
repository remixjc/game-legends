import { classes, zones, contracts, medicine, supplyNames, spawnEnemies, distance, clamp } from './world.js';
import { lineOfTravel, planWalk, standable, stepOnMap, zoneRoute } from './navigation.js';
import { startMotion, stepGait, turnFacing } from './motion.js';
import { enemyLoot, lootLabel } from './loot.js';
import { attackRoll, equipment, qualities, restoreEquipment, sellPrice, slots, totalStats, wearing } from './equipment.js';

const experience = level => 65 + (level - 1) * 48;
const whole = (value, fallback, min = 0, max = 999999) =>
  Number.isFinite(value) ? clamp(Math.floor(value), min, max) : fallback;

export class Game {
  constructor(saved = {}, random = Math.random) {
    const kind = Object.hasOwn(classes, saved.kind) ? saved.kind : 'warrior';
    this.time = 0;
    this.zone = 'plaza';
    this.drops = [];
    this.lootByZone = new Map();
    this.mobsByZone = new Map();
    this.random = random;
    this.effects = [];
    this.events = [];
    this.target = null;
    this.friend = null;
    this.cooldowns = [0, 0, 0];
    this.nextHeatDecay = 35;
    this.pvpUntil = 0;
    this.medicine = {};
    this.lootDry = { field: whole(saved.lootDry?.field, 0, 0, 4), tomb: whole(saved.lootDry?.tomb, 0, 0, 4) };
    this.player = {
      kind, level: whole(saved.level, 1, 1, 99), xp: whole(saved.xp, 0),
      gold: whole(saved.gold, 30), heat: whole(saved.heat, 0, 0, 180),
      potion: whole(saved.potion, 5, 0, 99), mana: whole(saved.mana, 3, 0, 99),
      scroll: whole(saved.scroll, 2, 0, 99), ...restoreEquipment(saved),
      counts: Object.fromEntries(contracts.map(({ id }) => [id, whole(saved.counts?.[id], 0)])),
      claimed: Object.fromEntries(contracts.map(({ id }) => [id, saved.claimed?.[id] === true])),
      face: 1, facing: 0, stride: 0, lastHit: -15, shieldUntil: 0, moving: false, dead: false,
    };
    this.updateLoadout();
    this.log('营地药铺可购买补给。', 'muted');
    this.log('你来到红名村校场。', 'system');
    if (saved.jailed === true) this.startPrison();
    else this.enter('plaza', { silent: true, force: true });
  }

  get zoneData() { return zones[this.zone]; }
  get role() { return classes[this.player.kind]; }
  get maxHp() { return this.role.hp + (this.player.level - 1) * 17 + this.bonuses.health; }
  get maxMp() { return this.role.mp + (this.player.level - 1) * 10 + this.bonuses.mana; }
  get nextLevel() { return experience(this.player.level); }
  get status() { return this.player.heat >= 60 ? '红名' : this.player.heat >= 25 ? '黄名' : '白名'; }
  get locked() { return this.player.dead || this.zone === 'prison' || this.time - this.player.lastHit < 4 || this.pvpUntil > this.time; }

  get canChangeGear() { return !this.locked && !this.pendingCast; }

  updateLoadout() {
    const p = this.player;
    this.loadout = wearing(p.bag, p.equipped);
    this.bonuses = totalStats(this.loadout);
    if (p.hp !== undefined) {
      p.hp = Math.min(p.hp, this.maxHp);
      p.mp = Math.min(p.mp, this.maxMp);
      p.hpEcho = Math.min(p.hpEcho ?? p.hp, this.maxHp);
    }
  }

  snapshot() {
    const { kind, level, xp, gold, heat, potion, mana, scroll, bag, equipped, counts, claimed } = this.player;
    return { kind, level, xp, gold, heat, potion, mana, scroll, bag, equipped, counts, claimed, lootDry: this.lootDry,
      jailed: this.zone === 'prison' || (this.player.dead && this.deathPrison) };
  }

  log(message, tone = 'muted') {
    this.events.unshift({ message, tone });
    if (this.events.length > 35) this.events.pop();
  }

  hint(message) { this.notice = { message, until: this.time + 2.8 }; }

  fill() {
    Object.assign(this.player, { hp: this.maxHp, mp: this.maxMp, lastHit: -15, shieldUntil: 0, dead: false, deathAt: null, recoil: null, hpEcho: null, poison: null });
    this.medicine = {};
  }

  enter(zone, { silent = false, force = false, position, arrival } = {}) {
    if (!Object.hasOwn(zones, zone)) return false;
    if (!force && this.locked && (!arrival || this.player.dead || this.zone === 'prison' || this.pvpUntil > this.time)) {
      this.hint(this.zone === 'prison' ? '完成服刑后才能离开地牢。' : this.player.dead ? '请先复活。' : '脱离战斗后才能前往其他地区。');
      return false;
    }
    if (!force && this.zone === zone) return false;
    this.lootByZone.set(this.zone, this.drops);
    if (this.enemies && this.zone !== 'prison') this.mobsByZone.set(this.zone, { at: this.time, enemies: this.enemies });
    this.zone = zone;
    if (force) this.pvpUntil = 0;
    const map = zones[zone];
    const spawn = position ?? map.spawn;
    const exit = map.exits.find(([area]) => area === arrival);
    const inset = exit ? Math.max(1, Math.hypot(spawn[0] - exit[1], spawn[1] - exit[2])) : 1;
    const point = exit ? { x: exit[1] + (spawn[0] - exit[1]) * 106 / inset, y: exit[2] + (spawn[1] - exit[2]) * 106 / inset }
      : { x: spawn[0], y: spawn[1] };
    Object.assign(this.player, standable(map, point) ? point : { x: spawn[0], y: spawn[1] },
      { moving: false, running: false, stride: 0, lastStride: 0, walkPhase: 0, gait: 0, pace: 0, stopUntil: 0, animation: null, facing: 0, path: null });
    if (force || zone === 'village') this.fill();
    const previous = this.mobsByZone.get(zone);
    this.enemies = previous?.enemies ?? spawnEnemies(zone, this.time);
    for (const enemy of this.enemies) {
      enemy.swing = null;
      enemy.windup = null;
      if (enemy.alive && previous && this.time - previous.at > 8) {
        Object.assign(enemy, { x: enemy.homeX, y: enemy.homeY, hostile: false, path: null, duelUntil: 0, animation: null });
      }
    }
    this.target = null;
    this.destination = null;
    this.pursuit = null;
    this.dropTarget = null;
    this.interaction = null;
    this.travelPlan = [];
    this.pendingCast = null;
    this.bufferedCast = null;
    this.effects = [];
    this.drops = (this.lootByZone.get(zone) ?? []).filter(drop => drop.until > this.time);
    this.notice = null;
    if (!silent) this.log('你进入了' + zones[zone].name + '。', zone === 'prison' ? 'danger' : 'system');
    return true;
  }

  pickClass(kind) {
    if (!Object.hasOwn(classes, kind) || kind === this.player.kind) return false;
    if (this.locked || this.friend) { this.hint('请在脱离战斗并退出好友 PK 后切换职业。'); return false; }
    this.player.kind = kind;
    this.bufferedCast = null;
    this.pendingCast = null;
    this.player.animation = null;
    this.cooldowns.fill(0);
    this.fill();
    this.log('已切换为' + this.role.name + '。', 'system');
    return true;
  }

  stopMoving() {
    this.destination = null;
    this.pursuit = null;
    this.dropTarget = null;
    this.interaction = null;
    this.travelPlan = [];
    this.player.path = null;
  }

  walk(x, y, { run = false } = {}) {
    if (this.player.dead) return;
    this.bufferedCast = null;
    this.stopMoving();
    this.pathTo({ x, y }, run);
  }

  pathTo(point, run) {
    const p = this.player;
    const waypoints = planWalk(zones[this.zone], p, point);
    p.path = { waypoints, goal: point, until: this.time + .32 };
    p.runTo = run;
    this.destination = waypoints.at(-1) ?? null;
  }

  interact(kind, point) {
    if (this.player.dead) return;
    this.stopMoving();
    this.pathTo(point, true);
    this.interaction = { kind, point };
  }

  requestTravel(to) {
    if (to === this.zone) return false;
    if (this.zone === 'prison' || this.player.dead) {
      this.hint(this.zone === 'prison' ? '完成服刑后才能离开地牢。' : '请先复活。');
      return false;
    }
    const steps = zoneRoute(this.zone, to);
    if (!steps.length) return false;
    this.approachExit(steps[0]);
    this.travelPlan = steps.slice(1);
    return true;
  }

  approachExit(to) {
    const exit = zones[this.zone].exits.find(([area]) => area === to);
    if (exit) this.interact(to, { x: exit[1], y: exit[2] });
  }

  checkInteraction() {
    let action = this.interaction;
    if (!action && this.player.moving) {
      const exit = zones[this.zone].exits.find(([, x, y]) => distance(this.player, { x, y }) < 18);
      if (exit) action = { kind: exit[0], point: { x: exit[1], y: exit[2] } };
    }
    if (!action || distance(this.player, action.point) > 32) return;
    if (action.kind === 'shop') {
      this.stopMoving();
      this.openShop?.();
      return;
    }
    const remaining = this.travelPlan;
    if (this.pvpUntil > this.time) {
      if (!this.interaction) this.hint('脱战后再通过校场出口。');
      return;
    }
    if (this.enter(action.kind, { arrival: this.zone }) && remaining.length) {
      this.approachExit(remaining[0]);
      this.travelPlan = remaining.slice(1);
    }
  }

  select(target, chase = true) {
    if (this.player.dead || !target?.alive) return;
    this.stopMoving();
    this.target = target;
    if (chase) this.pursuit = target;
  }

  nearest() {
    return [...this.enemies.filter(enemy => !this.friend || !enemy.pk), this.zone === 'plaza' ? this.friend : null]
      .filter(enemy => enemy?.alive)
      .sort((a, b) => distance(this.player, a) - distance(this.player, b));
  }

  cycleTarget() {
    const list = this.nearest();
    const index = list.indexOf(this.target);
    this.select(list[(index + 1) % list.length]);
  }

  recoveryUntil() {
    const action = this.player.animation;
    return action ? action.start + action.recovery + (action.landed ? action.freeze : 0) : 0;
  }

  cast(index, { stay = false, point, queued = false } = {}) {
    const skill = this.role.skills[index];
    const p = this.player;
    if (!skill || p.dead || this.cooldowns[index] > this.time) return false;
    if (p.mp < skill.cost) { this.hint('法力不足。'); return false; }
    if (this.pendingCast || this.recoveryUntil() > this.time || p.stopUntil > this.time) {
      if (!queued && index !== 0) this.bufferedCast = { index, stay, point, until: this.time + .75 };
      return !queued && index !== 0;
    }

    const selfCast = skill.kind === 'heal' || skill.kind === 'shield';
    const target = selfCast ? null : this.target?.alive ? this.target : stay && point ? null : this.nearest()[0];
    if (!selfCast && !target && !stay) { this.hint('附近没有可以攻击的目标。'); return false; }
    const canHit = target && distance(p, target) <= skill.range && lineOfTravel(zones[this.zone], p, target);
    if (target && !stay && this.pursuit !== target) this.select(target);
    if (!selfCast && !canHit && !stay) {
      if (index !== 0 && !queued) this.hint('正在接近目标。');
      if (index !== 0 && !queued) this.bufferedCast = { index, stay, point, until: this.time + 2 };
      return false;
    }
    if (stay) this.stopMoving();
    if (target || point) turnFacing(p, (point ?? target).x - p.x, (point ?? target).y - p.y);
    const timing = startMotion(p, skill.kind, this.time);
    p.mp -= skill.cost;
    this.cooldowns[index] = this.time + skill.cooldown;
    this.pendingCast = { index, skill, target: canHit ? target : null, at: this.time + timing.impact };
    if (this.zone === 'plaza' && this.friend?.alive) this.friendMotion?.(index);
    if (['strike', 'cleave', 'dash'].includes(skill.kind)) this.onSound?.('swing');
    return true;
  }

  resolveCast({ index, skill, target }) {
    const p = this.player;
    const zone = zones[this.zone];
    const from = { x: p.x, y: p.y };
    if (skill.kind === 'heal') {
      this.heal(62);
      this.effect('ring', p, this.role.color, 82);
    } else if (skill.kind === 'shield') {
      p.shieldUntil = this.time + 4;
      this.effect('ring', p, this.role.color, 70);
    } else if (target?.alive && distance(p, target) <= skill.range + 12 && lineOfTravel(zone, p, target)) {
      if (skill.kind === 'dash') {
        const delta = distance(p, target) || 1;
        const travel = Math.max(0, delta - 39) / delta;
        Object.assign(p, {
          x: p.x + (target.x - p.x) * travel, y: p.y + (target.y - p.y) * travel,
        });
        this.effect('trail', p, '#dae3ef', 0, from);
      }
      p.animation.landed = true;
      if (!['strike', 'cleave'].includes(skill.kind)) this.effect(skill.kind, target, this.role.color, skill.kind === 'area' ? 115 : 74, from);
      if (target === this.friend) {
        this.engage(target, true);
        this.friendStrike?.(index, from);
      } else {
        const { amount, critical } = attackRoll(skill, p.level, this.bonuses, target.pk, this.random);
        if (skill.kind === 'poison') {
          target.poisonUntil = this.time + 4.2;
          target.nextPoison = this.time + .8;
        }
        this.hitEnemy(target, amount, { kind: skill.kind, source: from, critical });
        if (skill.kind === 'area') {
          for (const enemy of this.enemies) {
            if (enemy !== target && enemy.alive && distance(target, enemy) < 112 && lineOfTravel(zone, target, enemy)) {
              this.hitEnemy(enemy, Math.round(amount * .62), { kind: skill.kind, source: target, critical });
            }
          }
        }
      }
    }
    if (!['strike', 'cleave', 'dash'].includes(skill.kind)) this.onSound?.(skill.kind);
  }

  engage(opponent, attacking) {
    const newFight = (opponent.duelUntil ?? 0) <= this.time;
    if (newFight) {
      opponent.unlawful = attacking && (opponent.heat ?? 0) < 25;
      if (opponent.unlawful) {
        this.addHeat(30);
        this.log('先攻白名 · 罪恶 +30', 'danger');
      }
    }
    opponent.duelUntil = this.pvpUntil = this.time + 6;
  }

  winDuel(opponent) {
    if (opponent.unlawful) {
      this.addHeat(36);
      this.log('击败白名对手 · 罪恶 +36', 'danger');
    }
    this.player.counts.pk++;
    this.pvpUntil = Math.max(this.time + 2.5, ...[...this.enemies, this.friend]
      .filter(other => other?.alive && other !== opponent && other.pk).map(other => other.duelUntil ?? 0));
  }

  wound(actor, amount, source, kind, guarded = false, critical = false) {
    const heavy = critical || kind === 'cleave' || kind === 'slam' || kind === 'dash';
    const quiet = kind === 'poison-tick';
    const origin = Number.isFinite(source?.x) && Number.isFinite(source?.y) ? source : { x: actor.x - 1, y: actor.y };
    const range = distance(actor, origin) || 1;
    const height = actor === this.player ? 83 : (actor.size ?? 90) * .74;
    this.effect('text', actor, guarded ? '#b6defe' : heavy ? '#ffc678' : actor === this.player ? '#ff8979' : '#ffe7c0',
      height, null, (critical ? '暴击 ' : guarded ? '格挡 ' : '') + '−' + amount, heavy);
    if (quiet) return;
    actor.hpEcho = Math.max(actor.hp + amount, actor.hpEcho ?? 0);
    actor.lastHit = this.time;
    const dx = (actor.x - origin.x) / range, dy = (actor.y - origin.y) / range;
    actor.recoil = { dx, dy, heavy, at: this.time, guarded };
    actor.stopUntil = this.time + (heavy ? .125 : .073);
    this.effect('impact', actor, guarded ? '#a3cfff' : heavy ? '#ffc370' : '#ffe0a7',
      height * .69, { x: dx, y: dy }, '', heavy);
    this.onSound?.(guarded ? 'block' : heavy ? 'heavy-hit' : 'hit');
  }

  hitEnemy(enemy, damage, { kind = 'strike', source = this.player, critical = false } = {}) {
    if (!enemy.alive) return;
    if (enemy.pk) this.engage(enemy, true);
    enemy.hostile = true;
    const amount = Math.min(enemy.hp, damage);
    enemy.hp -= amount;
    this.wound(enemy, amount, source, kind, false, critical);
    if (enemy.hp > 0) return;
    enemy.alive = false;
    enemy.moving = false;
    enemy.deathAt = this.time;
    enemy.swing = null;
    enemy.spawnAt = this.time + (enemy.boss ? 72 : enemy.elite ? 38 : enemy.pk ? 29 : 12 + this.random() * 8);
    enemy.windup = null;
    if (this.target === enemy) { this.target = null; this.pursuit = null; }
    this.rewardXp(enemy.xp);
    this.log('击败' + enemy.name + ' · 经验 +' + enemy.xp, enemy.pk ? 'danger' : 'combat');
    if (this.zone === 'prison') {
      this.prisonKills++;
      if (this.prisonKills >= 2) this.prisonUntil = Math.min(this.prisonUntil, this.time + .86);
      return;
    }
    if (enemy.pk) this.winDuel(enemy);
    else if (enemy.boss) this.player.counts.boss++;
    else this.player.counts.hunt++;
    this.scatter(enemy, enemyLoot(enemy, this.lootDry, this.random));
    this.onSound?.('down');
  }

  rewardXp(amount) {
    const p = this.player;
    if (p.level >= 99) return;
    p.xp += amount;
    while (p.xp >= experience(p.level) && p.level < 99) {
      p.xp -= experience(p.level);
      p.level++;
      p.hp = Math.min(this.maxHp, p.hp + 32);
      p.mp = Math.min(this.maxMp, p.mp + 23);
      this.log('升到了 ' + p.level + ' 级！', 'system');
      this.effect('ring', p, '#ffeab3', 113);
      this.onSound?.('level');
    }
    if (p.level === 99) p.xp = 0;
  }

  addHeat(amount) {
    const before = this.status;
    this.player.heat = clamp(this.player.heat + amount, 0, 180);
    if (amount > 0) this.nextHeatDecay = this.time + 32;
    if (this.status !== before) this.log('你的名号变为' + this.status + '。', 'danger');
  }

  takeDamage(amount, source, kind = 'strike', critical = false) {
    const p = this.player;
    if (p.dead || this.zone === 'village') return;
    if ((source.pk || source.remote) && kind !== 'poison-tick') this.engage(source, false);
    const guarded = p.shieldUntil > this.time;
    if (guarded) amount = Math.ceil(amount * .42);
    if (kind !== 'poison-tick') amount -= Math.min(this.bonuses.defense, Math.floor(amount * .60));
    amount = Math.min(Math.ceil(p.hp), amount);
    p.hp = Math.max(0, p.hp - amount);
    this.wound(p, amount, source, kind, guarded, critical);
    if (p.hp > 0) return;
    p.dead = true;
    p.deathAt = this.time;
    this.pendingCast = null;
    this.bufferedCast = null;
    this.stopMoving();
    p.moving = false;
    this.deathPrison = p.heat >= 60;
    const lostLoot = this.deathPrison ? this.dropEquipped() : null;
    if (this.deathPrison) this.onInventoryChange?.();
    this.log('你被' + source.name + '击倒。', 'danger');
    if (source === this.friend) this.friendFall?.(lostLoot);
    else if (lostLoot) this.scatter(p, [lostLoot], 75);
    this.onSound?.('down');
  }

  dropEquipped() {
    const p = this.player;
    const item = this.loadout[Math.floor(this.random() * this.loadout.length)];
    if (item) {
      const type = equipment[item.base];
      p.equipped[type.slot] = null;
      p.bag = p.bag.filter(held => held.id !== item.id);
      this.updateLoadout();
      this.log('红名阵亡 · 掉落' + lootLabel({ item }, true) + '（' + slots[type.slot] + '）', 'danger');
      return { item };
    }
    const lost = Math.min(20, p.gold);
    if (!lost) return null;
    p.gold -= lost;
    this.log('红名阵亡 · 掉落 ' + lost + ' 金币。', 'danger');
    return { gold: lost };
  }

  respawn() {
    if (!this.player.dead) return;
    if (this.deathPrison) this.startPrison();
    else this.enter('village', { force: true });
  }

  startPrison() {
    this.enter('prison', { force: true });
    this.prisonUntil = this.time + 30 + clamp(Math.floor((this.player.heat - 60) / 9), 0, 14);
    this.prisonKills = 0;
  }

  release() {
    this.player.heat = 0;
    this.enter('village', { force: true });
    this.log('服刑结束，罪恶已洗清。', 'system');
  }

  heal(amount) {
    const previous = this.player.hp;
    this.player.hp = Math.min(this.maxHp, this.player.hp + amount);
    const healed = Math.floor(this.player.hp - previous);
    if (healed > 0) this.effect('text', this.player, '#c0e49d', 72, null, '+' + healed);
  }

  use(item) {
    const p = this.player;
    if (p.dead || !['potion', 'mana', 'scroll'].includes(item)) return false;
    if (p[item] < 1) { this.hint('没有该补给了，可在营地药铺购买。'); return false; }
    if (item === 'scroll') {
      if (this.zone === 'village') { this.hint('你已经在营地。'); return false; }
      if (!this.enter('village')) return false;
    } else {
      const stat = item === 'potion' ? 'hp' : 'mp';
      const max = item === 'potion' ? this.maxHp : this.maxMp;
      if (p[stat] >= max - 1) { this.hint(item === 'potion' ? '生命已满。' : '法力已满。'); return false; }
      if (this.medicine[item]?.until > this.time) {
        this.hint(supplyNames[item] + '还在冷却。');
        return false;
      }
      const dose = medicine[item];
      this.medicine[item] = { ...dose, remaining: dose.ticks, next: this.time + .18, until: this.time + dose.cooldown };
      this.effect('ring', p, item === 'potion' ? '#badc8a' : '#8ab7ff', 62);
    }
    p[item]--;
    this.onSound?.('item');
    return true;
  }

  buy(item) {
    const p = this.player;
    const price = { potion: 12, mana: 10, scroll: 18 }[item];
    if (this.zone !== 'village' || !Number.isInteger(price) || p.gold < price || p[item] >= 99) return false;
    p.gold -= price;
    p[item]++;
    this.onSound?.('item');
    return true;
  }

  claim(id) {
    const entry = contracts.find(contract => contract.id === id);
    if (!entry || this.player.counts[id] < entry.goal || this.player.claimed[id]) return false;
    this.player.claimed[id] = true;
    this.player.gold += entry.gold;
    this.log('悬赏「' + entry.name + '」 · +' + entry.gold + ' 金币', 'system');
    this.onSound?.('item');
    return true;
  }

  equip(id) {
    if (!this.canChangeGear) return false;
    const p = this.player;
    const item = p.bag.find(item => item.id === id);
    if (!item) return false;
    const slot = equipment[item.base].slot;
    p.equipped[slot] = p.equipped[slot] === id ? null : id;
    this.updateLoadout();
    this.onInventoryChange?.();
    return true;
  }

  sell(id) {
    if (this.zone !== 'village' || this.player.dead) return false;
    const p = this.player;
    const item = p.bag.find(item => item.id === id);
    if (!item || p.equipped[equipment[item.base].slot] === id) return false;
    p.bag = p.bag.filter(other => other.id !== id);
    p.gold += sellPrice(item);
    this.onInventoryChange?.();
    this.onSound?.('item');
    return true;
  }

  scatter(point, entries, lifetime = 65) {
    if (!entries.length) return;
    const offset = this.random() * Math.PI * 2;
    for (const [index, entry] of entries.entries()) {
      const angle = offset + index * Math.PI * 2 / entries.length;
      const radius = entries.length === 1 ? 12 : 31 + index % 2 * 12;
      const landing = { x: point.x + Math.cos(angle) * radius, y: point.y + Math.sin(angle) * radius * .74 };
      const fallback = { x: point.x + Math.cos(angle) * 15, y: point.y + Math.sin(angle) * 11 };
      const spot = [landing, fallback].find(candidate => standable(zones[this.zone], candidate)) ?? point;
      this.drops.push({ x: spot.x, y: spot.y, ...entry, born: this.time, until: this.time + lifetime });
    }
    if (entries.some(entry => entry.item && (entry.item.affixes.length || equipment[entry.item.base].tier !== 'fine'))) this.onSound?.('loot');
  }

  collect(drop) {
    if (this.player.dead || !this.drops.includes(drop)) return;
    if (distance(this.player, drop) > 59 || !lineOfTravel(zones[this.zone], this.player, drop)) {
      this.walk(drop.x, drop.y);
      this.dropTarget = drop;
      return;
    }
    this.drops = this.drops.filter(other => other !== drop);
    this.dropTarget = null;
    if (drop.item) {
      const item = drop.item;
      if (this.player.bag.some(held => held.id === item.id)) return;
      this.player.bag.push(item);
      const label = lootLabel(drop, true);
      this.log('拾取' + label + ' · 可在行囊穿戴', 'system');
      this.effect('text', drop, item.affixes.length ? '#ffd58e' : qualities[equipment[item.base].tier].color, 23, null, label);
      this.onInventoryChange?.();
    } else if (drop.supply) {
      const p = this.player;
      if (p[drop.supply] < 99) p[drop.supply]++;
      else p.gold += 4;
      this.effect('text', drop, '#dac3a2', 21, null, '+' + lootLabel(drop));
    } else {
      this.player.gold += drop.gold;
      this.effect('text', drop, '#efc476', 22, null, '+' + lootLabel(drop));
    }
    this.onSound?.(drop.item != null ? 'loot' : 'item');
  }

  pickNearby() {
    const priority = drop => distance(this.player, drop) - (drop.item != null ? 60 : drop.supply ? 13 : 0);
    const nearest = this.drops.filter(drop => distance(this.player, drop) < 148)
      .sort((a, b) => priority(a) - priority(b))[0];
    if (nearest) this.collect(nearest);
    else this.hint('附近没有掉落。');
  }

  tickMedicine() {
    const p = this.player;
    for (const [item, dose] of Object.entries(this.medicine)) {
      if (!dose.remaining || this.time < dose.next) continue;
      const stat = item === 'potion' ? 'hp' : 'mp';
      const max = item === 'potion' ? this.maxHp : this.maxMp;
      const amount = Math.max(0, Math.min(max - p[stat], dose.total / dose.ticks));
      p[stat] += amount;
      if (amount >= 1) this.effect('text', p, item === 'potion' ? '#b9dd91' : '#a5caff', 62, null, '+' + Math.ceil(amount));
      dose.remaining--;
      dose.next += dose.interval;
    }
  }

  effect(kind, point, color, size, from = null, text = '', heavy = false) {
    const life = kind === 'text' ? .78 : kind === 'impact' ? heavy ? .29 : .23 : kind === 'step' ? .25 : .42;
    this.effects.push({ kind, x: point.x, y: point.y, color, size, from, text, heavy, until: this.time + life, life });
  }

  tick(dt, direction = null, attack = false, stand = false) {
    this.time += dt;
    this.effects = this.effects.filter(effect => effect.until > this.time);
    this.drops = this.drops.filter(drop => drop.until > this.time);
    const p = this.player;
    if (p.dead) return;
    if (this.zone === 'prison' && this.time >= this.prisonUntil) { this.release(); return; }
    if (p.heat > 0 && this.zone !== 'prison' && this.time > this.nextHeatDecay && this.time - p.lastHit > 10 && this.pvpUntil <= this.time) {
      this.addHeat(-4);
      this.nextHeatDecay = this.time + 15;
    }
    const poison = p.poison;
    if (poison && this.time >= poison.next) {
      poison.next += .75;
      if (--poison.ticks === 0) p.poison = null;
      this.takeDamage(5, poison.source, 'poison-tick');
      if (p.dead) return;
    }
    this.tickMedicine();
    this.tickHealthEcho(p, dt);
    p.mp = Math.min(this.maxMp, p.mp + dt * (this.zone === 'village' ? 13 : 2.0));
    if (this.zone === 'village' || this.time - p.lastHit > 9 && this.pvpUntil <= this.time) {
      p.hp = Math.min(this.maxHp, p.hp + dt * (this.zone === 'village' ? 26 : 1.6));
    }

    p.moving = false;
    p.running = false;
    if (this.pendingCast && this.time >= this.pendingCast.at) {
      const action = this.pendingCast;
      this.pendingCast = null;
      this.resolveCast(action);
    }
    if (direction) {
      this.bufferedCast = null;
      this.stopMoving();
    }
    if (this.bufferedCast) {
      const buffered = this.bufferedCast;
      if (buffered.until <= this.time || this.cast(buffered.index, { ...buffered, queued: true })) this.bufferedCast = null;
    }
    const canMove = !this.pendingCast && this.recoveryUntil() <= this.time && (p.stopUntil ?? 0) <= this.time && !stand;
    const goal = this.pursuit?.alive ? this.pursuit : null;
    const reachable = goal && lineOfTravel(zones[this.zone], p, goal);
    const chasing = goal && (!reachable || distance(p, goal) > this.role.skills[0].range * .88);
    const traveling = !goal && this.destination;
    const moving = canMove && (direction || chasing || traveling);
    p.pace = moving ? Math.min(1, (p.pace ?? 0) + dt * 12) : 0;
    if (moving) {
      const step = this.role.speed * p.pace * dt;
      if (direction) {
        p.running = !!direction.run;
        this.move(p, direction.x * 1000, direction.y * 1000, step * (p.running ? 1.65 : 1));
      } else if (chasing) {
        p.running = distance(p, goal) > this.role.skills[0].range + 82;
        if (distance(p, goal) > 11) this.seek(p, goal, step * (p.running ? 1.58 : 1));
      } else {
        p.running = p.runTo && distance(p, this.destination) > 45;
        if (!this.walkPath(p, step * (p.running ? 1.65 : 1))) this.destination = null;
      }
    }
    const foot = Math.floor((p.walkPhase ?? 0) * 2);
    stepGait(p, dt);
    if (p.moving && Math.floor(p.walkPhase * 2) !== foot) {
      this.effect('step', p, zones[this.zone].tint, p.running ? 15 : 10);
      this.onSound?.(p.running ? 'run-step' : 'step');
    }
    if (this.dropTarget && distance(p, this.dropTarget) <= 59 && lineOfTravel(zones[this.zone], p, this.dropTarget)) this.collect(this.dropTarget);
    this.checkInteraction();
    if (attack) this.cast(0, { stay: stand });
    else if (this.pursuit?.alive && distance(p, this.pursuit) <= this.role.skills[0].range &&
      lineOfTravel(zones[this.zone], p, this.pursuit)) this.cast(0);
    const zone = this.zone;
    for (const enemy of this.enemies) {
      this.tickEnemy(enemy, dt);
      stepGait(enemy, dt);
      if (this.zone !== zone || p.dead) break;
    }
  }

  walkPath(entity, step) {
    const path = entity.path?.waypoints;
    if (!path?.length) return false;
    if (distance(entity, path[0]) < 3) path.shift();
    if (!path.length) return false;
    const goal = path[0];
    this.move(entity, goal.x - entity.x, goal.y - entity.y, step);
    return true;
  }

  seek(entity, goal, step) {
    const zone = zones[this.zone];
    if (lineOfTravel(zone, entity, goal)) {
      entity.path = null;
      this.move(entity, goal.x - entity.x, goal.y - entity.y, step);
      return;
    }
    if (!entity.path || entity.path.until < this.time && (!entity.path.waypoints.length || distance(entity.path.goal, goal) > 24)) {
      entity.path = { waypoints: planWalk(zone, entity, goal), goal: { x: goal.x, y: goal.y }, until: this.time + .38 };
    }
    this.walkPath(entity, step);
  }

  move(entity, dx, dy, step) {
    const delta = Math.hypot(dx, dy);
    if (!delta) return;
    const fraction = Math.min(step, delta) / delta;
    const point = stepOnMap(zones[this.zone], entity, dx * fraction, dy * fraction);
    const moved = distance(entity, point);
    entity.moving = moved > .15;
    if (entity.moving) {
      entity.stride = (entity.stride ?? 0) + moved;
      turnFacing(entity, point.x - entity.x, point.y - entity.y);
      Object.assign(entity, point);
    }
  }

  tickHealthEcho(actor, dt) {
    if (this.time - actor.lastHit < .15) return;
    actor.hpEcho = Math.max(actor.hp, (actor.hpEcho ?? actor.hp) - dt * (actor.maxHp ?? this.maxHp) * 1.42);
  }

  tickEnemy(enemy, dt) {
    if (!enemy.alive) {
      if (this.zone === 'prison' || this.time < enemy.spawnAt) return;
      Object.assign(enemy, { x: enemy.homeX, y: enemy.homeY, alive: true, hp: enemy.maxHp,
        hostile: false, poisonUntil: 0, lastAttack: this.time, lastSpecial: this.time, lastHit: -5,
        stride: 0, walkPhase: 0, gait: 0, path: null, animation: null, deathAt: null, swing: null,
        lastStride: 0, stopUntil: 0, recoil: null, hpEcho: null, duelUntil: 0, unlawful: false, tonic: false });
    }
    enemy.moving = false;
    this.tickHealthEcho(enemy, dt);
    if (enemy.poisonUntil > this.time && enemy.nextPoison <= this.time) {
      enemy.nextPoison = this.time + .85;
      this.hitEnemy(enemy, 10 + this.player.level, { kind: 'poison-tick' });
      if (!enemy.alive) return;
    }
    const p = this.player;
    if (enemy.pk && this.friend) { enemy.hostile = false; return; }
    const delta = distance(p, enemy);
    const zone = zones[this.zone];
    if (enemy.windup) {
      if (this.time < enemy.windup.until) return;
      if (Math.hypot(p.x - enemy.windup.x, (p.y - enemy.windup.y) / .65) <= 99) this.takeDamage(enemy.damage, enemy, 'slam');
      this.effect('area', enemy.windup, '#ff7247', 110);
      enemy.windup = null;
      enemy.lastAttack = this.time;
      return;
    }
    if (enemy.swing) {
      if (this.time < enemy.swing.at) return;
      const { kind } = enemy.swing;
      enemy.swing = null;
      if (delta <= enemy.range + 10 && lineOfTravel(zone, enemy, p)) {
        enemy.animation.landed = true;
        if (kind === 'bolt') this.effect(kind, p, '#ec7767', 50, enemy);
        this.takeDamage(enemy.boss ? 17 : enemy.damage, enemy, kind);
      }
      return;
    }
    const home = { x: enemy.homeX, y: enemy.homeY };
    if (delta < enemy.active) enemy.hostile = true;
    if (delta > 310 && this.time - enemy.lastHit > 3) enemy.hostile = false;
    if ((enemy.stopUntil ?? 0) > this.time) return;
    if (!enemy.hostile) {
      if (distance(enemy, home) > 5) this.seek(enemy, home, enemy.speed * .62 * dt);
      return;
    }
    const reachable = lineOfTravel(zone, enemy, p);
    turnFacing(enemy, p.x - enemy.x, p.y - enemy.y);
    if (enemy.pk && !enemy.tonic && enemy.hp < enemy.maxHp * .30) {
      enemy.tonic = true;
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + 29);
      this.effect('text', enemy, '#bddd9b', 60, null, '+29');
    }
    if (enemy.boss && delta < 218 && this.time - enemy.lastSpecial > 3.1 && reachable) {
      const timing = startMotion(enemy, 'slam', this.time);
      enemy.lastSpecial = this.time;
      enemy.windup = { x: p.x, y: p.y, until: this.time + timing.impact };
      return;
    }
    if (delta <= enemy.range && reachable && this.time - enemy.lastAttack > (enemy.boss ? 1.46 : enemy.pk ? .96 : enemy.elite ? 1.08 : 1.29)) {
      const kind = enemy.art === 'mage' ? 'bolt' : 'strike';
      const timing = startMotion(enemy, kind, this.time);
      enemy.lastAttack = this.time;
      enemy.swing = { kind, at: this.time + timing.impact };
    } else if (!reachable || delta > enemy.range * .88) this.seek(enemy, p, enemy.speed * dt);
  }
}
