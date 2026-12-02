import { classes, zones, contracts, gear, spawnEnemies, distance, clamp } from './world.js';
import { lineOfTravel, planWalk, standable, stepOnMap, zoneRoute } from './navigation.js';
import { attackTiming, turnFacing } from './motion.js';

const experience = level => 65 + (level - 1) * 48;
const whole = (value, fallback, min = 0, max = 999999) =>
  Number.isFinite(value) ? clamp(Math.floor(value), min, max) : fallback;

export class Game {
  constructor(saved = {}) {
    const kind = Object.hasOwn(classes, saved.kind) ? saved.kind : 'warrior';
    this.time = 0;
    this.zone = 'plaza';
    this.drops = [];
    this.effects = [];
    this.events = [];
    this.target = null;
    this.friend = null;
    this.cooldowns = [0, 0, 0];
    this.nextHeatDecay = 20;
    this.player = {
      kind, level: whole(saved.level, 1, 1, 99), xp: whole(saved.xp, 0),
      gold: whole(saved.gold, 30), heat: whole(saved.heat, 0, 0, 180),
      potion: whole(saved.potion, 5, 0, 99), mana: whole(saved.mana, 3, 0, 99),
      scroll: whole(saved.scroll, 2, 0, 99), bag: Array.from(new Set(
        Array.isArray(saved.bag) ? saved.bag.filter(item => Number.isInteger(item) && gear[item]) : [])),
      equipped: Number.isInteger(saved.equipped) && gear[saved.equipped] ? saved.equipped : null,
      counts: Object.fromEntries(contracts.map(({ id }) => [id, whole(saved.counts?.[id], 0)])),
      claimed: Object.fromEntries(contracts.map(({ id }) => [id, saved.claimed?.[id] === true])),
      face: 1, facing: 0, stride: 0, lastHit: -15, shieldUntil: 0, moving: false, dead: false,
    };
    if (!this.player.bag.includes(this.player.equipped)) this.player.equipped = null;
    this.log('营地药铺可购买补给。', 'muted');
    this.log('你来到红名村校场。', 'system');
    if (saved.jailed === true) this.startPrison();
    else this.enter('plaza', { silent: true, force: true });
  }

  get zoneData() { return zones[this.zone]; }
  get role() { return classes[this.player.kind]; }
  get maxHp() { return this.role.hp + (this.player.level - 1) * 17; }
  get maxMp() { return this.role.mp + (this.player.level - 1) * 10; }
  get nextLevel() { return experience(this.player.level); }
  get status() { return this.player.heat >= 60 ? '红名' : this.player.heat >= 25 ? '黄名' : '白名'; }
  get locked() { return this.player.dead || this.zone === 'prison' || this.time - this.player.lastHit < 4; }

  snapshot() {
    const { kind, level, xp, gold, heat, potion, mana, scroll, bag, equipped, counts, claimed } = this.player;
    return { kind, level, xp, gold, heat, potion, mana, scroll, bag, equipped, counts, claimed,
      jailed: this.zone === 'prison' || (this.player.dead && this.deathPrison) };
  }

  log(message, tone = 'muted') {
    this.events.unshift({ message, tone });
    if (this.events.length > 35) this.events.pop();
  }

  hint(message) { this.notice = { message, until: this.time + 2.8 }; }

  fill() {
    Object.assign(this.player, { hp: this.maxHp, mp: this.maxMp, lastHit: -15, shieldUntil: 0, dead: false, deathAt: null });
  }

  enter(zone, { silent = false, force = false, position, arrival } = {}) {
    if (!Object.hasOwn(zones, zone)) return false;
    if (!force && this.locked && (!arrival || this.player.dead || this.zone === 'prison')) {
      this.hint(this.zone === 'prison' ? '完成服刑后才能离开地牢。' : this.player.dead ? '请先复活。' : '脱离战斗后才能前往其他地区。');
      return false;
    }
    if (!force && this.zone === zone) return false;
    this.zone = zone;
    const map = zones[zone];
    const spawn = position ?? map.spawn;
    const exit = map.exits.find(([area]) => area === arrival);
    const inset = exit ? Math.max(1, Math.hypot(spawn[0] - exit[1], spawn[1] - exit[2])) : 1;
    const point = exit ? { x: exit[1] + (spawn[0] - exit[1]) * 106 / inset, y: exit[2] + (spawn[1] - exit[2]) * 106 / inset }
      : { x: spawn[0], y: spawn[1] };
    Object.assign(this.player, standable(map, point) ? point : { x: spawn[0], y: spawn[1] },
      { moving: false, running: false, stride: 0, animation: null, facing: 0, path: null });
    if (force || zone === 'village') this.fill();
    this.enemies = spawnEnemies(zone, this.time);
    this.target = null;
    this.destination = null;
    this.pursuit = null;
    this.dropTarget = null;
    this.interaction = null;
    this.travelPlan = [];
    this.pendingCast = null;
    this.bufferedCast = null;
    this.effects = [];
    this.drops = [];
    this.notice = null;
    if (!silent) this.log('你进入了' + zones[zone].name + '。', zone === 'prison' ? 'danger' : 'system');
    return true;
  }

  pickClass(kind) {
    if (!Object.hasOwn(classes, kind) || kind === this.player.kind) return false;
    if (this.locked || this.friend) { this.hint('请在脱离战斗并退出好友 PK 后切换职业。'); return false; }
    this.player.kind = kind;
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

  cast(index, { stay = false, point } = {}) {
    const skill = this.role.skills[index];
    const p = this.player;
    if (!skill || p.dead || this.cooldowns[index] > this.time) return false;
    if (p.mp < skill.cost) { this.hint('法力不足。'); return false; }
    if (this.pendingCast) {
      if (index !== 0) this.bufferedCast = { index, stay, point };
      return index !== 0;
    }

    const selfCast = skill.kind === 'heal' || skill.kind === 'shield';
    const target = selfCast ? null : this.target?.alive ? this.target : stay && point ? null : this.nearest()[0];
    if (!selfCast && !target && !stay) { this.hint('附近没有可以攻击的目标。'); return false; }
    const canHit = target && distance(p, target) <= skill.range && lineOfTravel(zones[this.zone], p, target);
    if (target && !stay && this.pursuit !== target) this.select(target);
    if (!selfCast && !canHit && !stay) {
      if (index !== 0) this.hint('目标超出技能范围。正在接近。');
      return false;
    }
    if (stay) this.stopMoving();
    if (target || point) turnFacing(p, (point ?? target).x - p.x, (point ?? target).y - p.y);
    const timing = attackTiming(skill.kind);
    p.animation = { ...timing, start: this.time, kind: skill.kind };
    p.moving = false;
    p.mp -= skill.cost;
    this.cooldowns[index] = this.time + skill.cooldown;
    this.pendingCast = { index, skill, target: canHit ? target : null, at: this.time + timing.impact };
    if (target === this.friend && target) this.friendMotion?.(index);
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
      this.effect(skill.kind, target, this.role.color, skill.kind === 'area' ? 115 : 74, from);
      if (target === this.friend) this.friendStrike?.(index, from);
      else {
        const damage = skill.damage + (p.level - 1) * 2 + (gear[p.equipped]?.bonus ?? 0);
        if (skill.kind === 'poison') {
          target.poisonUntil = this.time + 4.2;
          target.nextPoison = this.time + .8;
        }
        this.hitEnemy(target, damage);
        if (skill.kind === 'area') {
          for (const enemy of this.enemies) {
            if (enemy !== target && enemy.alive && distance(target, enemy) < 112 && lineOfTravel(zone, target, enemy)) {
              this.hitEnemy(enemy, Math.round(damage * .62));
            }
          }
        }
      }
    } else if (skill.kind === 'strike' || skill.kind === 'dash') {
      const angle = p.facing * Math.PI / 4;
      this.effect('strike', { x: p.x + Math.sin(angle) * 42, y: p.y - Math.cos(angle) * 37 }, this.role.color, 45, from);
    }
    this.onSound?.(skill.kind);
  }

  hitEnemy(enemy, damage) {
    if (!enemy.alive) return;
    if (enemy.pk && !enemy.hostile) this.addHeat(32);
    enemy.hostile = true;
    enemy.hp = Math.max(0, enemy.hp - damage);
    enemy.lastHit = this.time;
    this.effect('text', enemy, enemy.boss ? '#ffc774' : '#ffdcac', enemy.size - 10, null, '−' + damage);
    if (enemy.hp > 0) return;
    enemy.alive = false;
    enemy.moving = false;
    enemy.deathAt = this.time;
    enemy.swing = null;
    enemy.spawnAt = this.time + (enemy.boss ? 42 : enemy.pk ? 17 : 10);
    enemy.windup = null;
    if (this.target === enemy) { this.target = null; this.pursuit = null; }
    this.rewardXp(enemy.xp);
    this.log('击败' + enemy.name + ' · 经验 +' + enemy.xp, enemy.pk ? 'danger' : 'combat');
    if (this.zone === 'prison') {
      this.prisonKills++;
      if (this.prisonKills >= 2) this.prisonUntil = Math.min(this.prisonUntil, this.time + .86);
      return;
    }
    if (enemy.pk) {
      this.addHeat(32);
      this.player.counts.pk++;
    } else if (enemy.boss) this.player.counts.boss++;
    else this.player.counts.hunt++;
    const resting = { x: enemy.x, y: enemy.y + 12 };
    const drop = standable(zones[this.zone], resting) ? resting : { x: enemy.x, y: enemy.y };
    this.drops.push({
      ...drop, gold: enemy.gold, until: this.time + 50,
      item: enemy.boss ? 2 : enemy.art === 'skeleton' ? (this.player.counts.hunt % 2 === 0 ? 1 : null)
        : enemy.pk || this.player.counts.hunt % 3 === 0 ? 0 : null,
    });
    this.onSound?.('down');
  }

  rewardXp(amount) {
    const p = this.player;
    if (p.level >= 99) return;
    p.xp += amount;
    while (p.xp >= experience(p.level) && p.level < 99) {
      p.xp -= experience(p.level);
      p.level++;
      this.fill();
      this.log('升到了 ' + p.level + ' 级！', 'system');
      this.effect('ring', p, '#ffeab3', 113);
      this.onSound?.('level');
    }
    if (p.level === 99) p.xp = 0;
  }

  addHeat(amount) {
    const before = this.status;
    this.player.heat = clamp(this.player.heat + amount, 0, 180);
    if (amount > 0) this.nextHeatDecay = this.time + 20;
    if (this.status !== before) this.log('你的名号变为' + this.status + '。', 'danger');
  }

  takeDamage(amount, source) {
    const p = this.player;
    if (p.dead || this.zone === 'village') return;
    if (p.shieldUntil > this.time) amount = Math.ceil(amount * .42);
    p.lastHit = this.time;
    p.hp = Math.max(0, p.hp - amount);
    this.effect('text', p, '#ff7b6d', 75, null, '−' + amount);
    if (p.hp > 0) return;
    p.dead = true;
    p.deathAt = this.time;
    this.pendingCast = null;
    this.bufferedCast = null;
    this.stopMoving();
    p.moving = false;
    this.deathPrison = p.heat >= 60;
    if (this.deathPrison) {
      const item = p.equipped ?? p.bag.at(-1);
      if (item != null) {
        p.bag = p.bag.filter(held => held !== item);
        if (item === p.equipped) p.equipped = null;
        this.log('红名阵亡 · 掉落' + gear[item].name + '。', 'danger');
      } else {
        const lost = Math.min(20, p.gold);
        p.gold -= lost;
        if (lost) this.log('红名阵亡 · 掉落 ' + lost + ' 金币。', 'danger');
      }
    }
    this.log('你被' + source.name + '击倒。', 'danger');
    if (source === this.friend) this.friendFall?.();
    this.onSound?.('down');
  }

  respawn() {
    if (!this.player.dead) return;
    if (this.deathPrison) this.startPrison();
    else this.enter('village', { force: true });
  }

  startPrison() {
    this.enter('prison', { force: true });
    this.prisonUntil = this.time + 24;
    this.prisonKills = 0;
  }

  release() {
    this.player.heat = 0;
    this.enter('village', { force: true });
    this.log('服刑结束，罪恶已洗清。', 'system');
  }

  heal(amount) {
    this.player.hp = Math.min(this.maxHp, this.player.hp + amount);
    this.effect('text', this.player, '#c0e49d', 79, null, '+' + amount);
  }

  use(item) {
    const p = this.player;
    if (p.dead || !['potion', 'mana', 'scroll'].includes(item)) return false;
    if (p[item] < 1) { this.hint('没有该补给了，可在营地药铺购买。'); return false; }
    if (item === 'scroll') {
      if (this.zone === 'village') { this.hint('你已经在营地。'); return false; }
      if (!this.enter('village')) return false;
    } else if (item === 'potion') {
      if (p.hp >= this.maxHp - 1) { this.hint('生命已满。'); return false; }
      this.heal(Math.min(85, Math.ceil(this.maxHp - p.hp)));
      this.effect('ring', p, '#b5d986', 66);
    } else {
      if (p.mp >= this.maxMp - 1) { this.hint('法力已满。'); return false; }
      p.mp = Math.min(this.maxMp, p.mp + 65);
      this.effect('ring', p, '#87b2ff', 66);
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

  equip(item) {
    if (!this.player.bag.includes(item)) return false;
    this.player.equipped = this.player.equipped === item ? null : item;
    return true;
  }

  collect(drop) {
    if (this.player.dead || !this.drops.includes(drop)) return;
    if (distance(this.player, drop) > 72 || !lineOfTravel(zones[this.zone], this.player, drop)) {
      this.walk(drop.x, drop.y);
      this.dropTarget = drop;
      return;
    }
    this.drops = this.drops.filter(other => other !== drop);
    this.dropTarget = null;
    this.player.gold += drop.gold;
    if (drop.item != null && !this.player.bag.includes(drop.item)) {
      this.player.bag.push(drop.item);
      this.log('拾取' + gear[drop.item].name + ' · 可在行囊穿戴', 'system');
    } else if (drop.item != null) this.player.gold += 8;
    this.effect('text', drop, '#f2c46e', 40, null, '+' + drop.gold + ' 金币');
    this.onSound?.('item');
  }

  pickNearby() {
    const nearest = this.drops.slice().sort((a, b) => distance(this.player, a) - distance(this.player, b))[0];
    if (nearest) this.collect(nearest);
    else this.hint('附近没有掉落。');
  }

  effect(kind, point, color, size, from = null, text = '') {
    const life = kind === 'text' ? .85 : .42;
    this.effects.push({ kind, x: point.x, y: point.y, color, size, from, text, until: this.time + life, life });
  }

  tick(dt, direction = null, attack = false, stand = false) {
    this.time += dt;
    this.effects = this.effects.filter(effect => effect.until > this.time);
    this.drops = this.drops.filter(drop => drop.until > this.time);
    const p = this.player;
    if (p.dead) return;
    if (this.zone === 'prison' && this.time >= this.prisonUntil) { this.release(); return; }
    if (p.heat > 0 && this.zone !== 'prison' && this.time > this.nextHeatDecay && this.time - p.lastHit > 6) {
      this.addHeat(-4);
      this.nextHeatDecay = this.time + 12;
    }
    p.mp = Math.min(this.maxMp, p.mp + dt * 2.8);
    if (this.zone === 'village' || this.time - p.lastHit > 5) p.hp = Math.min(this.maxHp, p.hp + dt * (this.zone === 'village' ? 26 : 3));

    p.moving = false;
    p.running = false;
    if (this.pendingCast && this.time >= this.pendingCast.at) {
      const action = this.pendingCast;
      this.pendingCast = null;
      this.resolveCast(action);
    }
    if (!this.pendingCast && this.bufferedCast && this.time >= (p.animation?.start ?? 0) + .26) {
      const { index, stay, point } = this.bufferedCast;
      this.bufferedCast = null;
      this.cast(index, { stay, point });
    }
    if (direction) this.stopMoving();
    if (!this.pendingCast && !stand) {
      if (direction) {
        p.running = !!direction.run;
        this.move(p, direction.x * 1000, direction.y * 1000, this.role.speed * dt * (p.running ? 1.65 : 1));
      } else {
        const goal = this.pursuit?.alive ? this.pursuit : null;
        const reachable = goal && lineOfTravel(zones[this.zone], p, goal);
        if (goal && (!reachable || distance(p, goal) > this.role.skills[0].range * .83)) {
          p.running = true;
          this.seek(p, goal, this.role.speed * dt * 1.50);
        } else if (!goal && this.destination) {
          p.running = p.runTo;
          if (!this.walkPath(p, this.role.speed * dt * (p.runTo ? 1.65 : 1))) this.destination = null;
        }
      }
    }
    if (this.dropTarget && distance(p, this.dropTarget) <= 72 && lineOfTravel(zones[this.zone], p, this.dropTarget)) this.collect(this.dropTarget);
    this.checkInteraction();
    if (attack) this.cast(0, { stay: stand });
    else if (this.pursuit?.alive && distance(p, this.pursuit) <= this.role.skills[0].range &&
      lineOfTravel(zones[this.zone], p, this.pursuit)) this.cast(0);
    const zone = this.zone;
    for (const enemy of this.enemies) {
      this.tickEnemy(enemy, dt);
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

  tickEnemy(enemy, dt) {
    if (!enemy.alive) {
      if (this.zone === 'prison' || this.time < enemy.spawnAt) return;
      Object.assign(enemy, { x: enemy.homeX, y: enemy.homeY, alive: true, hp: enemy.maxHp,
        hostile: false, poisonUntil: 0, lastAttack: this.time, lastSpecial: this.time, lastHit: -5,
        stride: 0, path: null, animation: null, deathAt: null, swing: null });
    }
    enemy.moving = false;
    if (enemy.poisonUntil > this.time && enemy.nextPoison <= this.time) {
      enemy.nextPoison = this.time + .85;
      this.hitEnemy(enemy, 10 + this.player.level);
      if (!enemy.alive) return;
    }
    const p = this.player;
    if (enemy.pk && this.friend) { enemy.hostile = false; return; }
    const delta = distance(p, enemy);
    const zone = zones[this.zone];
    if (enemy.windup) {
      if (this.time < enemy.windup.until) return;
      if (Math.hypot(p.x - enemy.windup.x, (p.y - enemy.windup.y) / .65) <= 99) this.takeDamage(enemy.damage, enemy);
      this.effect('area', enemy.windup, '#ff7247', 110);
      enemy.windup = null;
      enemy.lastAttack = this.time;
      return;
    }
    if (enemy.swing) {
      if (this.time < enemy.swing.at) return;
      const { kind } = enemy.swing;
      enemy.swing = null;
      if (delta <= enemy.range + 14 && lineOfTravel(zone, enemy, p)) {
        this.effect(kind, p, '#ec7767', 50, enemy);
        this.takeDamage(enemy.boss ? 17 : enemy.damage, enemy);
      }
      return;
    }
    const home = { x: enemy.homeX, y: enemy.homeY };
    if (delta < enemy.active) enemy.hostile = true;
    if (delta > 310 && this.time - enemy.lastHit > 3) enemy.hostile = false;
    if (!enemy.hostile) {
      if (distance(enemy, home) > 5) this.seek(enemy, home, enemy.speed * .62 * dt);
      return;
    }
    const reachable = lineOfTravel(zone, enemy, p);
    turnFacing(enemy, p.x - enemy.x, p.y - enemy.y);
    if (enemy.boss && delta < 218 && this.time - enemy.lastSpecial > 3.1 && reachable) {
      const timing = attackTiming('slam');
      enemy.lastSpecial = this.time;
      enemy.animation = { ...timing, start: this.time, kind: 'slam' };
      enemy.windup = { x: p.x, y: p.y, until: this.time + timing.impact };
      return;
    }
    if (delta <= enemy.range && reachable && this.time - enemy.lastAttack > (enemy.boss ? 1.6 : 1.25)) {
      const kind = enemy.art === 'mage' ? 'bolt' : 'strike';
      const timing = attackTiming(kind);
      enemy.lastAttack = this.time;
      enemy.animation = { ...timing, start: this.time, kind };
      enemy.swing = { kind, at: this.time + timing.impact };
    } else if (!reachable || delta > enemy.range * .88) this.seek(enemy, p, enemy.speed * dt);
  }
}
