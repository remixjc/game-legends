import { WIDTH, HEIGHT, zones, classes, gear, artUrl, clamp, distance } from './world.js';

const sprites = ['warrior', 'mage', 'taoist', 'straw', 'cat', 'boar', 'skeleton', 'boss', 'gold', 'shard'];
const font = '"PingFang SC", "Microsoft YaHei", sans-serif';

export class Battlefield {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.images = new Map();
    this.art = null;
    this.cameraX = null;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    this.load('plaza');
    for (const icon of sprites) this.load(icon);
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
    this.scale = Math.max(width / WIDTH, height / HEIGHT);
    this.viewWidth = width / this.scale;
    this.viewHeight = height / this.scale;
    this.cameraX = null;
  }

  render(time) {
    const ctx = this.ctx, game = this.game, p = game.player;
    if (!this.width) return;
    if (this.art !== game.zone) {
      this.art = game.zone;
      this.cameraX = null;
    }
    const x = clamp(p.x - this.viewWidth * .49, 0, WIDTH - this.viewWidth);
    this.cameraX = this.cameraX == null ? x : this.cameraX + (x - this.cameraX) * .16;
    this.cameraY = Math.max(0, HEIGHT - this.viewHeight) * .5;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#2b2019';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cameraX, -this.cameraY);
    const map = this.load(game.zone);
    if (map.complete && map.naturalWidth) ctx.drawImage(map, 0, 0, WIDTH, HEIGHT);
    this.shade();
    this.dust(time);
    const actors = this.actors();
    for (const enemy of actors) if (enemy.windup) this.warning(enemy.windup);
    if (game.destination) this.marker(game.destination);
    for (const exit of zones[game.zone].exits) this.sign(exit[1], exit[2], exit[3], '›');
    if (zones[game.zone].shop) this.sign(...zones[game.zone].shop, '药铺', '+');
    for (const drop of game.drops) this.drop(drop);
    for (const enemy of actors.sort((a, b) => a.y - b.y)) this.actor(enemy, time);
    for (const effect of game.effects) this.effect(effect);
    ctx.restore();
  }

  actors() {
    const { enemies, player, friend, zone } = this.game;
    return [...enemies.filter(enemy => enemy.alive && (!friend || !enemy.pk)),
      ...(friend?.alive && zone === 'plaza' ? [friend] : []), player];
  }

  shade() {
    const ctx = this.ctx;
    const vignette = ctx.createRadialGradient(505, 355, 200, 501, 345, 617);
    vignette.addColorStop(0, '#21140900');
    vignette.addColorStop(1, '#100b07aa');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const bottom = ctx.createLinearGradient(0, 512, 0, 612);
    bottom.addColorStop(0, '#17100a00');
    bottom.addColorStop(1, '#17100a80');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, 512, WIDTH, 100);
  }

  dust(time) {
    if (this.reduce.matches) return;
    const ctx = this.ctx;
    for (let i = 0; i < 25; i++) {
      const x = (i * 131.37 + time * (6 + i % 7)) % WIDTH;
      const y = 150 + (i * 109.2 + time * (i % 3 - 1.5) + HEIGHT) % 417;
      ctx.globalAlpha = .13 + (1 + Math.sin(time + i)) * .16;
      ctx.fillStyle = i % 4 ? '#e9bb7d' : '#ff9656';
      ctx.fillRect(x, y, i % 4 ? 1.6 : 2.7, 1.4);
    }
    ctx.globalAlpha = 1;
  }

  signX(x) { return clamp(x, this.cameraX + 54, this.cameraX + this.viewWidth - 54); }

  sign(x, y, label, icon) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(this.signX(x), y);
    ctx.fillStyle = '#21160dde';
    ctx.strokeStyle = '#c599667a';
    ctx.beginPath();
    ctx.roundRect(-46, -13, 92, 26, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3d5a6';
    ctx.font = '600 13px ' + font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label + ' ' + icon, 0, .6);
    ctx.restore();
  }

  marker(point) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#f3c88aa0';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, 12, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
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

  actor(actor, time) {
    const ctx = this.ctx, game = this.game;
    const player = actor === game.player, selected = actor === game.target;
    const art = player ? actor.kind : actor.art;
    const height = (player ? 107 : actor.size) * (.76 + actor.y / 1750);
    const image = this.images.get(art);
    const width = (image?.naturalWidth / image?.naturalHeight || .72) * height;
    const { x, y } = actor;
    const bob = this.reduce.matches ? 0 : Math.sin(time * (actor.moving ? 18 : 3) + (player ? 0 : actor.homeX ?? 0)) * (actor.moving ? 3 : 1);
    const color = player ? (game.status === '红名' ? '#ff6c58' : game.status === '黄名' ? '#f7c561' : '#ffdf9c')
      : actor.pk ? '#ff887b' : actor.boss ? '#ffad69' : '#e5d3a7';

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#100a06a6';
    ctx.beginPath(); ctx.ellipse(2, 1, Math.max(14, width * .35), 8, 0, 0, Math.PI * 2); ctx.fill();
    if (player || actor.pk || selected) {
      ctx.strokeStyle = selected ? '#ff5b49' : color + (player ? 'e0' : '94');
      ctx.lineWidth = selected ? 2.6 : 1.4;
      ctx.shadowColor = color;
      ctx.shadowBlur = player || selected ? 9 : 5;
      ctx.beginPath(); ctx.ellipse(0, 0, selected ? 26 : 22, selected ? 10 : 8, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    if (image?.complete && image.naturalWidth) {
      ctx.save();
      if (actor.dead) { ctx.translate(8, -2); ctx.rotate(-1.28); ctx.globalAlpha = .76; }
      ctx.scale(actor.face || 1, 1);
      ctx.shadowColor = actor.pk || player && game.status === '红名' ? '#db4d3dae' : '#170f08b0';
      ctx.shadowBlur = actor.pk ? 9 : 4;
      if (actor.pk && !actor.remote) ctx.filter = 'sepia(.24) saturate(1.7)';
      if (game.time - actor.lastHit < .13) ctx.filter = 'brightness(1.6) saturate(1.25)';
      ctx.drawImage(image, -width / 2, -height + bob, width, height);
      ctx.restore();
    }
    if (player && actor.shieldUntil > game.time) {
      ctx.strokeStyle = '#91c1ffc0'; ctx.beginPath();
      ctx.ellipse(0, -47, 33, 53, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    if (actor.dead) return;
    const nameY = y - height - 19 + bob * .25;
    if (player) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(x, nameY - 31); ctx.lineTo(x + 5, nameY - 25);
      ctx.lineTo(x, nameY - 19); ctx.lineTo(x - 5, nameY - 25); ctx.fill();
    }
    this.text(player ? game.role.title : actor.name, x, nameY, color, player ? 16 : 14);
    if (!player) {
      const bar = actor.boss ? 76 : 48;
      ctx.fillStyle = '#140e0beb';
      ctx.fillRect(x - bar / 2 - 1, nameY + 6, bar + 2, 6);
      ctx.fillStyle = actor.pk ? '#dc564a' : actor.boss ? '#df864e' : '#a99057';
      ctx.fillRect(x - bar / 2, nameY + 7, bar * actor.hp / actor.maxHp, 4);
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
    if (shop && distance(point, { x: this.signX(shop[0]), y: shop[1] }) < 40) return { shop: true };
    const exit = zones[g.zone].exits.find(([, x, y]) => Math.abs(point.x - this.signX(x)) < 47 && Math.abs(point.y - y) < 20);
    if (exit) return { exit: exit[0] };
    const drop = g.drops.find(item => Math.abs(point.x - item.x) < 42 && Math.abs(point.y - item.y) < 32);
    if (drop) return { drop };
    const enemy = this.actors().filter(actor => actor !== g.player && Math.abs(point.x - actor.x) < (actor.boss ? 72 : 35) &&
      actor.y - point.y >= -12 && actor.y - point.y < actor.size + 22)
      .sort((a, b) => distance({ x: a.x, y: a.y - a.size * .45 }, point) - distance({ x: b.x, y: b.y - b.size * .45 }, point))[0];
    return enemy ? { enemy } : null;
  }
}
