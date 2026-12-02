import { WIDTH, HEIGHT, zones, gear, artUrl, clamp, distance } from './world.js';
import { CORPSE_TIME, drawRig } from './motion.js';
import { Scenery } from './scenery.js';

const sprites = ['warrior', 'mage', 'taoist', 'straw', 'cat', 'boar', 'skeleton', 'boss'];
const font = '"PingFang SC", "Microsoft YaHei", sans-serif';

export class Battlefield {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.images = new Map();
    this.art = null;
    this.scenery = new Scenery(name => this.load(name));
    this.cameraX = null;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    this.load('ground-sand');
    this.load('ground-slate');
    for (const name of sprites) this.load('rig-' + name);
    this.load('gold');
    this.load('shard');
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  load(name) {
    if (this.images.has(name)) return this.images.get(name);
    const image = new Image();
    image.decoding = 'async';
    image.src = artUrl(name);
    this.images.set(name, image);
    return image;
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    this.width = width; this.height = height;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.scale = clamp(Math.max(width / 1080, height / 625), .80, 1.38);
    this.viewWidth = Math.min(WIDTH, width / this.scale);
    this.viewHeight = Math.min(HEIGHT, height / this.scale);
    this.cameraX = this.cameraY = null;
  }

  render(time) {
    const ctx = this.ctx, game = this.game, p = game.player, zone = zones[game.zone];
    if (!this.width) return;
    if (this.art !== game.zone) {
      this.art = game.zone;
      this.cameraX = this.cameraY = null;
    }
    const x = clamp(p.x - this.viewWidth * .49, 0, WIDTH - this.viewWidth);
    const y = clamp(p.y - this.viewHeight * .62, 0, HEIGHT - this.viewHeight);
    const easing = this.reduce.matches ? 1 : .17;
    this.cameraX = this.cameraX == null ? x : this.cameraX + (x - this.cameraX) * easing;
    this.cameraY = this.cameraY == null ? y : this.cameraY + (y - this.cameraY) * easing;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = zone.falloff;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cameraX, -this.cameraY);
    const terrain = this.scenery.ground(zone);
    if (terrain) ctx.drawImage(terrain, 0, 0);
    this.scenery.lighting(ctx, zone.props, this.reduce.matches ? 0 : time);
    this.dust(time);
    const actors = this.actors();
    for (const actor of actors) if (actor.windup) this.warning(actor.windup);
    if (game.destination) this.marker(game.destination, game.player.runTo, time);
    for (const [, x, y] of zone.exits) this.portal(x, y, time);
    const layers = [
      ...zone.props.filter(([, x, y]) => x >= this.cameraX - 265 && x <= this.cameraX + this.viewWidth + 265 &&
        y >= this.cameraY - 80 && y <= this.cameraY + this.viewHeight + 280).map(prop => [prop[2], prop]),
      ...actors.map(actor => [actor.renderY ?? actor.y, actor]),
      ...game.drops.map(drop => [drop.y, drop]),
    ];
    for (const [, entry] of layers.sort((a, b) => a[0] - b[0])) {
      if (Array.isArray(entry)) this.scenery.object(ctx, entry);
      else if (Object.hasOwn(entry, 'gold') && Object.hasOwn(entry, 'until')) this.drop(entry);
      else this.actor(entry);
    }
    for (const [, x, y, label] of zone.exits) this.sign(x, y, label, '›');
    if (zone.shop) this.sign(...zone.shop, '药铺', '+');
    for (const effect of game.effects) this.effect(effect);
    ctx.restore();

    const vignette = ctx.createRadialGradient(this.width * .51, this.height * .49, this.height * .37,
      this.width * .51, this.height * .50, this.width * .60 + this.height * .17);
    vignette.addColorStop(0, '#1c120b00');
    vignette.addColorStop(1, zone.falloff + 'a5');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  actors(includeBodies = true) {
    const { enemies, player, friend, zone, time } = this.game;
    const visible = actor => actor?.alive || includeBodies && actor?.deathAt != null && time - actor.deathAt < CORPSE_TIME;
    return [...enemies.filter(enemy => visible(enemy) && (!friend || !enemy.pk)),
      ...(zone === 'plaza' && visible(friend) ? [friend] : []), player];
  }

  dust(time) {
    if (this.reduce.matches) return;
    const ctx = this.ctx;
    for (let i = 0; i < 25; i++) {
      const x = (i * 131.37 + time * (6 + i % 7)) % WIDTH;
      const y = (i * 109.2 + time * (i % 3 - 1.5) + HEIGHT) % HEIGHT;
      ctx.globalAlpha = .13 + (1 + Math.sin(time + i)) * .16;
      ctx.fillStyle = i % 4 ? '#e9bb7d' : '#ff9656';
      ctx.fillRect(x, y, i % 4 ? 1.6 : 2.7, 1.4);
    }
    ctx.globalAlpha = 1;
  }

  portal(x, y, time) {
    const ctx = this.ctx;
    const size = this.reduce.matches ? 31 : 28 + Math.sin(time * 3) * 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#dfad69b8';
    ctx.fillStyle = '#9c63452e';
    ctx.shadowColor = '#ec9e62';
    ctx.shadowBlur = 13;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * .49, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(13, 0); ctx.lineTo(0, 9); ctx.lineTo(-13, 0); ctx.closePath(); ctx.stroke();
    ctx.restore();
  }

  sign(x, y, label, icon) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y - 28);
    ctx.fillStyle = '#22160eea';
    ctx.strokeStyle = '#c59966a0';
    ctx.beginPath();
    ctx.roundRect(-41, -12, 82, 24, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3d5a6';
    ctx.font = '600 12px ' + font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label + ' ' + icon, 0, .6);
    ctx.restore();
  }

  marker(point, running, time) {
    const ctx = this.ctx;
    const pulse = this.reduce.matches ? 0 : Math.sin(time * 8) * 2;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.strokeStyle = running ? '#ffe2a6d7' : '#e9ba7abd';
    ctx.lineWidth = 1.5;
    const r = 10 + pulse;
    ctx.beginPath();
    ctx.moveTo(0, -r * .56); ctx.lineTo(r, 0); ctx.lineTo(0, r * .56); ctx.lineTo(-r, 0);
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }

  drop(drop) {
    const ctx = this.ctx, item = gear[drop.item], color = item?.color ?? '#efc36b';
    const name = item?.name ?? drop.gold + ' 金币';
    const glow = ctx.createLinearGradient(drop.x, drop.y - 56, drop.x, drop.y);
    glow.addColorStop(0, color + '00');
    glow.addColorStop(1, color + 'b0');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.moveTo(drop.x - 4, drop.y);
    ctx.lineTo(drop.x + 4, drop.y); ctx.lineTo(drop.x + 2, drop.y - 56); ctx.lineTo(drop.x - 2, drop.y - 56); ctx.fill();
    const image = this.images.get(item ? 'shard' : 'gold');
    if (image?.complete && image.naturalWidth) ctx.drawImage(image, drop.x - 10, drop.y - 11, 20, 18);
    this.text(name, drop.x, drop.y + 24, color, 12);
  }

  bodySize(actor) { return actor === this.game.player ? 101 : actor.size; }

  actor(actor) {
    const ctx = this.ctx, game = this.game;
    const player = actor === game.player, selected = actor === game.target;
    const art = player ? actor.kind : actor.art;
    const height = this.bodySize(actor), image = this.images.get('rig-' + art);
    const knockedDown = actor.deathAt != null;
    const age = game.time - (actor.deathAt ?? game.time);
    const x = actor.renderX ?? actor.x, y = actor.renderY ?? actor.y;
    const color = player ? (game.status === '红名' ? '#ff6c58' : game.status === '黄名' ? '#f7c561' : '#ffdf9c')
      : actor.pk ? '#ff9480' : actor.boss ? '#ffad69' : '#eee0b7';

    ctx.save();
    ctx.translate(x, y);
    if (knockedDown && !player) ctx.globalAlpha = Math.min(1, (CORPSE_TIME - age) / 1.2);
    ctx.fillStyle = '#100b08b0';
    ctx.beginPath();
    ctx.ellipse(2, 1, height * (knockedDown ? .31 : .25), 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!knockedDown && (player || actor.pk || selected)) {
      ctx.strokeStyle = selected ? '#ff6a54' : color + (player ? 'e5' : '8a');
      ctx.lineWidth = selected ? 2.4 : 1.4;
      ctx.shadowColor = color;
      ctx.shadowBlur = player || selected ? 7 : 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, selected ? 26 : 21, selected ? 10 : 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.save();
    if (!this.reduce.matches && game.time - actor.lastHit < .075) ctx.filter = 'brightness(1.38) saturate(1.23)';
    drawRig(ctx, image, art, actor.remote ? { ...actor, stride: actor.renderStride ?? actor.stride } : actor, game.time, height);
    ctx.restore();
    if (player && actor.shieldUntil > game.time) {
      ctx.strokeStyle = '#91c1ffc0'; ctx.beginPath();
      ctx.ellipse(0, -47, 33, 53, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    if (knockedDown) return;
    const nameY = y - height - 10;
    if (player) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(x, nameY - 24); ctx.lineTo(x + 5, nameY - 18);
      ctx.lineTo(x, nameY - 13); ctx.lineTo(x - 5, nameY - 18); ctx.fill();
    }
    this.text(player ? game.role.title : actor.name, x, nameY, color, player ? 15 : 13);
    if (!player) {
      const bar = actor.boss ? 76 : 46;
      ctx.fillStyle = '#140e0beb';
      ctx.fillRect(x - bar / 2 - 1, nameY + 5, bar + 2, 6);
      ctx.fillStyle = actor.pk ? '#dc564a' : actor.boss ? '#df864e' : '#bda365';
      ctx.fillRect(x - bar / 2, nameY + 6, bar * actor.hp / actor.maxHp, 4);
    }
  }

  text(text, x, y, color, size) {
    const ctx = this.ctx;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '650 ' + size + 'px ' + font;
    ctx.strokeStyle = '#170e0aec'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  warning(point) {
    const ctx = this.ctx;
    const progress = clamp((point.until - this.game.time) / .85, 0, 1);
    ctx.save();
    ctx.translate(point.x, point.y); ctx.scale(1, .65);
    ctx.strokeStyle = '#ff684c'; ctx.lineWidth = 3;
    ctx.fillStyle = '#c830234f';
    ctx.beginPath(); ctx.arc(0, 0, 99, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 99 * (1 - progress), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  effect(effect) {
    const { kind, x, y, color, size, life, until, from } = effect;
    const ctx = this.ctx;
    const progress = clamp(1 - (until - this.game.time) / life, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - progress) * 1.65);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = kind === 'text' ? 0 : 14;
    ctx.lineWidth = 4 - progress * 2;
    if (kind === 'text') {
      this.text(effect.text, x, y - size - progress * 46, color, 20);
    } else if (kind === 'bolt' && from) {
      ctx.beginPath(); ctx.moveTo(from.x, from.y - 50);
      ctx.lineTo(from.x + (x - from.x) * .35 + 14, y - 72);
      ctx.lineTo(x - 10, y - 64);
      ctx.lineTo(x, y - 31); ctx.stroke();
      ctx.strokeStyle = '#fff1d8'; ctx.lineWidth = 1;
      ctx.stroke();
    } else if (kind === 'trail' && from) {
      ctx.beginPath(); ctx.moveTo(from.x, from.y - 23);
      ctx.lineTo(x, y - 22); ctx.stroke();
    } else if (kind === 'strike' || kind === 'dash') {
      ctx.translate(x, y - 44); ctx.rotate(from && from.x > x ? -.53 : .53);
      ctx.beginPath(); ctx.ellipse(0, 0, 26 + progress * 30, 16 + progress * 12, 0, .3, 3.94); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 12 + size * progress, 7 + size * progress * .53, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / this.scale + (this.cameraX ?? 0),
      y: (event.clientY - rect.top) / this.scale + (this.cameraY ?? 0) };
  }

  targetAt(point) {
    const g = this.game;
    const shop = zones[g.zone].shop;
    if (shop && Math.abs(point.x - shop[0]) < 43 && point.y > shop[1] - 45 && point.y < shop[1] + 16) return { shop };
    const exit = zones[g.zone].exits.find(([, x, y]) => Math.abs(point.x - x) < 45 && point.y > y - 45 && point.y < y + 16);
    if (exit) return { exit };
    const drop = g.drops.find(item => Math.abs(point.x - item.x) < 42 && Math.abs(point.y - item.y) < 32);
    if (drop) return { drop };
    const enemy = this.actors(false).filter(actor => actor !== g.player && Math.abs(point.x - actor.x) < (actor.boss ? 72 : 35) &&
      actor.y - point.y >= -12 && actor.y - point.y < this.bodySize(actor) + 14)
      .sort((a, b) => distance({ x: a.x, y: a.y - a.size * .45 }, point) - distance({ x: b.x, y: b.y - b.size * .45 }, point))[0];
    return enemy ? { enemy } : null;
  }
}
