import { WIDTH, HEIGHT, zones, artUrl, clamp, distance } from './world.js';
import { CORPSE_TIME, HURT_TIME, drawRig } from './motion.js';
import { Scenery } from './scenery.js';
import { lootLabel } from './loot.js';
import { equipment, qualities } from './equipment.js';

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
    for (const name of ['gold', 'potion', 'mana', 'scroll', ...Object.values(equipment).map(item => item.icon)]) this.load(name);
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
      else if (Object.hasOwn(entry, 'born')) this.drop(entry);
      else this.actor(entry);
    }
    for (const [, x, y, label] of zone.exits) this.sign(x, y, label, '›');
    if (zone.shop) this.sign(...zone.shop, '药铺', '+');
    for (const effect of game.effects) this.effect(effect);
    this.worldEffects(ctx, p);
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

  worldEffects(ctx, player) {
    const recoil = player.recoil;
    const age = this.game.time - (recoil?.at ?? -2);
    if (age < 0 || age > .31 || recoil.guarded) return;
    const w = this.viewWidth, h = this.viewHeight;
    const cx = this.cameraX + w / 2, cy = this.cameraY + h / 2;
    const alpha = (recoil.heavy ? .54 : .37) * (1 - age / .31);
    const shade = ctx.createRadialGradient(cx, cy, Math.min(h, w) * .32, cx, cy, Math.max(h, w) * .57);
    ctx.save();
    shade.addColorStop(0, '#ad2d1900');
    shade.addColorStop(1, '#ad2d19');
    ctx.fillStyle = shade;
    ctx.globalAlpha = this.reduce.matches ? alpha * .54 : alpha;
    ctx.fillRect(this.cameraX, this.cameraY, w, h);
    ctx.restore();
  }

  drop(drop) {
    const ctx = this.ctx, gearItem = drop.item && equipment[drop.item.base];
    const premium = !!drop.item?.affixes.length;
    const color = premium ? '#ffd58e' : gearItem ? qualities[gearItem.tier].color : drop.supply ? '#e2b898' : '#f0cb81';
    const label = lootLabel(drop, true);
    const age = this.game.time - drop.born;
    const hop = this.reduce.matches ? 0 : Math.sin(Math.PI * clamp(age / .34, 0, 1)) * 20;
    ctx.save();
    ctx.translate(drop.x, drop.y);
    if (gearItem) {
      const beam = ctx.createLinearGradient(0, -55, 0, 0);
      beam.addColorStop(0, color + '00');
      beam.addColorStop(1, color + 'b8');
      ctx.fillStyle = beam;
      const height = premium || gearItem.tier === 'relic' ? 68 : 50;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
      ctx.lineTo(3, -height); ctx.lineTo(-3, -height); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#160e0790';
    ctx.beginPath(); ctx.ellipse(2, 2, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    const image = this.images.get(gearItem?.icon ?? drop.supply ?? 'gold');
    const size = gearItem ? 22 : 16;
    if (image?.complete && image.naturalWidth) {
      ctx.translate(0, -hop);
      ctx.rotate(gearItem ? -.22 : .12);
      ctx.drawImage(image, -size / 2, -size + 4, size, size);
      if (gearItem) { ctx.strokeStyle = color; ctx.lineWidth = 1.25; ctx.strokeRect(-size / 2, -size + 4, size, size); }
    }
    ctx.restore();
    const near = distance(this.game.player, drop) < 180;
    if (gearItem || near) this.text(label, drop.x, drop.y + (gearItem ? -26 : 14), color, gearItem ? 13 : 11);
  }

  slashTrail(actor, height) {
    const action = actor.animation;
    if (!action || !['strike', 'cleave', 'dash'].includes(action.kind)) return;
    const age = this.game.time - action.start - action.impact;
    if (age < -.058 || age > .175 || actor.deathAt != null || (!action.landed && actor.lastHit > action.start)) return;
    const ctx = this.ctx, heavy = action.kind === 'cleave';
    const phase = clamp((age + .058) / .23, 0, 1);
    const previous = clamp(phase - .52, 0, 1);
    const heading = (actor.facing ?? 2) * Math.PI / 4 - Math.PI / 2;
    const reverse = action.variation === 0 && action.kind === 'strike';
    const center = heading + (reverse ? .88 : -.98);
    const radians = (reverse ? -1 : 1) * (heavy ? 2.38 : 2.08);
    const taper = heavy ? 1.1 : 1;
    const length = height * (heavy ? .89 : .69);
    const samples = Math.ceil((phase - previous) * 26);
    const point = (fraction, radius) => {
      const angle = center + radians * fraction;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius * .53];
    };
    ctx.save();
    ctx.translate(0, -height * .53);
    ctx.globalAlpha = (1 - phase) * (heavy ? .94 : action.landed ? .83 : .65);
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const distance = samples ? i / samples : 0;
      ctx[i ? 'lineTo' : 'moveTo'](...point(previous + (phase - previous) * distance, length));
    }
    for (let i = samples; i >= 0; i--) {
      const distance = samples ? i / samples : 0;
      ctx.lineTo(...point(previous + (phase - previous) * distance, length - (3 + distance * 13) * taper));
    }
    ctx.closePath();
    ctx.fillStyle = heavy ? '#ef8d3d' : '#f1bc75';
    ctx.shadowColor = heavy ? '#ff7934' : '#e7a468';
    ctx.shadowBlur = heavy ? 9 : 4;
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      ctx[i ? 'lineTo' : 'moveTo'](...point(previous + (phase - previous) * (i / Math.max(1, samples)), length));
    }
    ctx.strokeStyle = '#fff4cb';
    ctx.lineWidth = heavy ? 2.6 : 1.7;
    ctx.stroke();
    ctx.restore();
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
      : actor.pk ? actor.heat >= 60 ? '#ff7865' : actor.heat >= 25 ? '#f4c368' : '#f0e5cc'
        : actor.boss ? '#ffad69' : actor.elite ? '#e4b083' : '#eee0b7';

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
    const hurt = game.time - actor.lastHit;
    if (!knockedDown && actor.recoil && hurt >= 0 && hurt < HURT_TIME) {
      const progress = hurt / HURT_TIME;
      const { dx, dy, heavy, guarded } = actor.recoil;
      const bump = Math.sin(Math.PI * progress ** .57) * (heavy ? 14 : 8) * (this.reduce.matches ? 0 : 1);
      ctx.translate(dx * bump, dy * bump * .54);
      if (progress < .43) {
        ctx.shadowColor = guarded ? '#a6ccff' : '#ffe4bb';
        ctx.shadowBlur = this.reduce.matches ? 4 : 6;
        if (!this.reduce.matches) ctx.filter = 'brightness(' + (1 + .46 * (1 - progress / .43)) + ')';
      }
    }
    const pictured = actor.remote ? { ...actor, stride: actor.renderStride ?? actor.stride } : actor;
    drawRig(ctx, image, art, pictured, game.time, height);
    ctx.restore();
    if (!knockedDown) this.slashTrail(actor, height);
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
      const tail = (actor.hpEcho ?? actor.hp) / actor.maxHp;
      ctx.fillStyle = '#ffcc8a';
      ctx.fillRect(x - bar / 2, nameY + 6, bar * tail, 4);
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
    const { kind, x, y, color, size, life, until, from, heavy } = effect;
    const ctx = this.ctx;
    const progress = clamp(1 - (until - this.game.time) / life, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - progress) * 1.65);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = kind === 'text' ? 0 : 14;
    ctx.lineWidth = 4 - progress * 2;
    if (kind === 'text') {
      const lift = this.reduce.matches ? 13 : (1 - (1 - progress) ** 2) * 28;
      const offset = heavy ? 5 : 0;
      this.text(effect.text, x + offset, y - size - 7 - lift, color, heavy ? 24 : 17);
    } else if (kind === 'impact') {
      this.impact(x, y - size, from, color, progress, heavy);
    } else if (kind === 'step') {
      if (!this.reduce.matches) {
        ctx.globalAlpha *= .29;
        ctx.fillStyle = color;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(x + (i - 1) * (5 + progress * 7), y - progress * (i + 1) * 2,
            2 + progress * size * .34, 1 + progress * 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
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

  impact(x, y, direction, color, progress, heavy) {
    const ctx = this.ctx;
    const angle = Math.atan2(direction.y * .60 - .17, direction.x);
    const range = heavy ? 42 : 26;
    const fixed = this.reduce.matches ? .23 : progress;
    ctx.translate(x, y);
    ctx.shadowColor = color;
    ctx.shadowBlur = heavy ? 9 : 5;
    ctx.strokeStyle = color;
    ctx.lineWidth = heavy ? 2.6 : 1.7;
    for (let i = 0; i < (heavy ? 9 : 6); i++) {
      const ray = angle + (i - 2.5) * .48;
      const travel = fixed * range * (.67 + (i % 3) * .12);
      const spread = (1 - progress) * (heavy ? 10 : 7);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ray) * travel, Math.sin(ray) * travel);
      ctx.lineTo(Math.cos(ray) * (travel + spread), Math.sin(ray) * (travel + spread));
      ctx.stroke();
    }
    if (progress < .48) {
      ctx.strokeStyle = '#fff0c7';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2 + fixed * 19, 2 + fixed * 11, angle * .38, 0, Math.PI * 2);
      ctx.stroke();
    }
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
    const drop = g.drops.map(item => [item, distance(point, { x: item.x, y: item.y - 5 })])
      .filter(([, delta]) => delta < 21).sort((a, b) => a[1] - b[1])[0]?.[0];
    if (drop) return { drop };
    const enemy = this.actors(false).filter(actor => actor !== g.player && Math.abs(point.x - actor.x) < (actor.boss ? 72 : 35) &&
      actor.y - point.y >= -12 && actor.y - point.y < this.bodySize(actor) + 14)
      .sort((a, b) => distance({ x: a.x, y: a.y - a.size * .45 }, point) - distance({ x: b.x, y: b.y - b.size * .45 }, point))[0];
    return enemy ? { enemy } : null;
  }
}
