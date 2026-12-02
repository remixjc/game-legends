import { Peer } from 'peerjs';
import { classes, clamp, distance, HEIGHT, WIDTH } from './world.js';
import { attackTiming, turnFacing } from './motion.js';

const prefix = 'redname-v2-';
const textError = type => ({
  'peer-unavailable': '邀请不存在或房主已退出，请确认口令。',
  'browser-incompatible': '当前浏览器无法建立好友连接。',
  'webrtc': '无法建立直连，请换用其他网络重试。',
  'network': '好友服务连接失败，请稍后重试。',
}[type] ?? '好友连接已中断。');

export class Duel {
  constructor(game, joinCode, handlers) {
    this.game = game;
    this.handlers = handlers;
    this.host = !joinCode;
    this.code = joinCode ?? Array.from(crypto.getRandomValues(new Uint8Array(6)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    this.peer = this.host ? new Peer(prefix + this.code) : new Peer();
    this.connection = null;
    this.lastPresence = 0;
    this.remoteAttacks = [0, 0, 0];
    this.remoteMotions = [0, 0, 0];
    this.pendingWin = null;
    this.closed = false;
    this.timeout = setTimeout(() => this.finish('连接超时，请确认好友在线后重试。'), 15000);
    this.peer.on('open', () => {
      if (this.closed) return;
      if (this.host) {
        clearTimeout(this.timeout);
        this.handlers.invite(this.code);
      } else this.attach(this.peer.connect(prefix + this.code, { label: 'redname-pk-v2', reliable: true, serialization: 'json' }));
    });
    this.peer.on('connection', connection => {
      if (!this.host || this.connection || connection.label !== 'redname-pk-v2') {
        connection.on('open', () => connection.close());
        return;
      }
      this.timeout = setTimeout(() => this.finish('连接超时，请重新创建邀请。'), 15000);
      this.attach(connection);
    });
    this.peer.on('error', error => this.finish(textError(error.type)));
    this.peer.on('disconnected', () => {
      if (!this.connection?.open) this.finish('好友服务连接已中断。');
    });
  }

  attach(connection) {
    this.connection = connection;
    connection.on('open', () => {
      if (this.closed) return;
      clearTimeout(this.timeout);
      if (this.game.locked) { this.finish('你仍在战斗中，请脱离战斗后重试。'); return; }
      const game = this.game;
      game.enter('plaza', { force: true, position: this.host ? [450, 488] : [567, 451] });
      game.cooldowns.fill(0);
      game.friend = {
        x: this.host ? 567 : 450, y: this.host ? 451 : 488,
        name: '好友', art: 'warrior', size: 100, hp: 220, maxHp: 220, face: 1, facing: this.host ? 6 : 2, stride: 0,
        pk: true, remote: true, alive: true, moving: false, lastHit: -10,
      };
      game.friendStrike = (index, from) => this.strike(index, from);
      game.friendMotion = index => this.send({ type: 'motion', index });
      game.friendFall = () => this.send({ type: 'fall' });
      game.log('好友已加入校场。', 'system');
      this.sendPresence();
      this.handlers.paired();
    });
    connection.on('data', data => this.receive(data));
    connection.on('close', () => this.finish('好友已离开校场。'));
    connection.on('error', error => this.finish(textError(error.type)));
  }

  send(message) {
    if (this.connection?.open) this.connection.send(message);
  }

  sendPresence() {
    const { game } = this;
    const { x, y, hp, kind, facing, moving, running, dead } = game.player;
    this.send({ type: 'presence', x: Math.round(x), y: Math.round(y), hp: Math.ceil(hp), kind,
      facing, moving, running, fighting: game.zone === 'plaza' && !dead, fallen: game.zone === 'plaza' && dead, hpMax: game.maxHp });
  }

  tick(dt) {
    if (!this.connection?.open || this.closed || !this.game.friend) return;
    const now = this.game.time;
    const friend = this.game.friend;
    const easing = 1 - Math.exp(-dt * 19);
    friend.renderX = (friend.renderX ?? friend.x) + (friend.x - (friend.renderX ?? friend.x)) * easing;
    friend.renderY = (friend.renderY ?? friend.y) + (friend.y - (friend.renderY ?? friend.y)) * easing;
    friend.renderStride = (friend.renderStride ?? friend.stride) + (friend.stride - (friend.renderStride ?? friend.stride)) * easing;
    if (now - this.lastPresence > .075) {
      this.lastPresence = now;
      this.sendPresence();
    }
  }

  strike(index, from) {
    const game = this.game;
    if (this.pendingWin == null || this.pendingWin + 5 < game.time) game.addHeat(32);
    this.pendingWin = game.time;
    this.send({ type: 'strike', index, x: Math.round(from.x), y: Math.round(from.y) });
  }

  receive(data) {
    const { game } = this;
    const enemy = game.friend;
    if (!enemy || !data || typeof data !== 'object') return;
    if (data.type === 'presence') {
      if (!Object.hasOwn(classes, data.kind) ||
        ![data.x, data.y, data.hp, data.hpMax].every(Number.isFinite)) return;
      const point = { x: clamp(data.x, 0, WIDTH), y: clamp(data.y, 0, HEIGHT) };
      const step = distance(enemy, point);
      if (data.moving === true && step < 100) enemy.stride += step;
      if (step >= 100 || !enemy.alive) {
        enemy.renderX = point.x;
        enemy.renderY = point.y;
      }
      Object.assign(enemy, point);
      if (Number.isInteger(data.facing) && data.facing >= 0 && data.facing < 8) enemy.facing = data.facing;
      enemy.moving = data.moving === true;
      enemy.running = data.running === true && enemy.moving;
      enemy.maxHp = clamp(data.hpMax, 1, 2000);
      const hp = clamp(data.hp, 0, enemy.maxHp);
      if (hp < enemy.hp && enemy.alive && hp > 0) enemy.lastHit = game.time;
      enemy.hp = hp;
      enemy.art = data.kind;
      enemy.name = '好友 · ' + classes[data.kind].name;
      enemy.alive = data.fighting === true && enemy.hp > 0;
      if (data.fallen === true && !enemy.alive) enemy.deathAt ??= game.time;
      else if (enemy.alive) enemy.deathAt = null;
      if (!enemy.alive && game.target === enemy) { game.target = null; game.pursuit = null; }
    } else if (data.type === 'motion') {
      const skill = Number.isInteger(data.index) && classes[enemy.art].skills[data.index];
      if (!skill || !enemy.alive || this.remoteMotions[data.index] > game.time) return;
      this.remoteMotions[data.index] = game.time + skill.cooldown - .08;
      turnFacing(enemy, game.player.x - enemy.x, game.player.y - enemy.y);
      enemy.animation = { ...attackTiming(skill.kind), start: game.time, kind: skill.kind };
    } else if (data.type === 'strike') {
      const skill = Number.isInteger(data.index) && classes[enemy.art].skills[data.index];
      if (!skill?.damage || !enemy.alive || game.zone !== 'plaza' || game.player.dead ||
        ![data.x, data.y].every(Number.isFinite) || distance(enemy, data) > (skill.kind === 'dash' ? 310 : 95) ||
        distance(game.player, data) > skill.range + 29 || this.remoteAttacks[data.index] > game.time) return;
      this.remoteAttacks[data.index] = game.time + skill.cooldown - .1;
      game.effect(skill.kind, game.player, classes[enemy.art].color, 82, data);
      game.takeDamage(skill.damage + (skill.kind === 'poison' ? 11 : 0), enemy);
      game.onSound?.(skill.kind);
    } else if (data.type === 'fall' && this.pendingWin != null && this.pendingWin + 4 > game.time && game.zone === 'plaza') {
      this.pendingWin = null;
      game.player.counts.pk++;
      game.addHeat(32);
      game.rewardXp(42);
      game.log('你在好友 PK 中击败了对手。', 'danger');
    }
  }

  finish(message) {
    if (!this.closed) this.handlers.ended(message);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timeout);
    this.connection?.close();
    this.peer.destroy();
    if (this.game.target === this.game.friend) this.game.target = null;
    if (this.game.pursuit === this.game.friend) this.game.pursuit = null;
    this.game.friend = null;
    this.game.friendStrike = null;
    this.game.friendMotion = null;
    this.game.friendFall = null;
  }
}
