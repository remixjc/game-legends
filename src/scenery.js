import { HEIGHT, WIDTH } from './maps.js';

function plane() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas.getContext('2d');
}
function ready(image) { return image?.complete && image.naturalWidth; }

export class Scenery {
  constructor(load) {
    this.load = load;
    this.layers = new WeakMap();
  }

  ground(zone) {
    const current = this.layers.get(zone);
    if (current) return current.canvas;
    const base = this.load('ground-' + zone.ground);
    const road = zone.road ? this.load('ground-' + zone.road) : null;
    if (!ready(base) || road && !ready(road)) return null;
    const surface = plane();
    surface.fillStyle = surface.createPattern(base, 'repeat');
    surface.fillRect(0, 0, WIDTH, HEIGHT);
    if (road) {
      const path = plane();
      path.lineCap = 'round';
      path.lineJoin = 'round';
      path.lineWidth = zone.roadWidth;
      path.shadowBlur = 37;
      path.shadowColor = '#fff';
      path.strokeStyle = '#fff';
      path.beginPath();
      for (const [index, [x, y]] of zone.roadPath.entries()) {
        if (index) path.lineTo(x, y);
        else path.moveTo(x, y);
      }
      path.stroke();
      const texture = plane();
      if (zone.road === 'slate') this.pave(texture, road);
      else {
        texture.fillStyle = texture.createPattern(road, 'repeat');
        texture.fillRect(0, 0, WIDTH, HEIGHT);
      }
      path.shadowBlur = 0;
      path.globalCompositeOperation = 'source-in';
      path.drawImage(texture.canvas, 0, 0);
      surface.drawImage(path.canvas, 0, 0);
    }

    surface.fillStyle = zone.tint + '29';
    surface.fillRect(0, 0, WIDTH, HEIGHT);
    this.patina(surface, zone);

    const shade = plane();
    shade.fillStyle = zone.falloff + 'd5';
    shade.fillRect(0, 0, WIDTH, HEIGHT);
    const mask = plane();
    mask.fillStyle = '#fff';
    mask.beginPath();
    for (const [index, [x, y]] of zone.bounds.entries()) {
      if (index) mask.lineTo(x, y);
      else mask.moveTo(x, y);
    }
    mask.closePath();
    mask.fill();
    const feathers = plane();
    // Blur on a separate surface so the soft alpha, including the transition
    // inside the polygon, is used as the input to the destination-out operation.
    feathers.filter = 'blur(19px)';
    feathers.drawImage(mask.canvas, 0, 0);
    shade.globalCompositeOperation = 'destination-out';
    shade.drawImage(feathers.canvas, 0, 0);
    surface.drawImage(shade.canvas, 0, 0);
    this.layers.set(zone, surface);
    return surface.canvas;
  }

  pave(ctx, source) {
    ctx.fillStyle = '#64503d';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const mineral = ctx.createPattern(source, 'repeat');
    ctx.globalAlpha = .15;
    ctx.fillStyle = mineral;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    const swatches = ['#866a51', '#9e8160', '#887054', '#ad8c6b', '#75604b', '#9b846e', '#8a6d52', '#705847'];
    for (let row = -8; row < 44; row++) {
      for (let col = -27; col < 33; col++) {
        const hash = Math.imul((col + 42) ^ 0x632b, (row + 32) ^ 0x517d) >>> 0;
        const x = col * 63 + row * 32 + (row % 2) * 22;
        const y = row * 33 - col * 14;
        if (x < -105 || x > WIDTH + 7 || y < -60 || y > HEIGHT + 30) continue;
        if (hash % 29 === 0) continue;
        const chip = hash % 6;
        ctx.save();
        ctx.translate(x, y);
        ctx.beginPath();
        ctx.moveTo(6 + chip, 0); ctx.lineTo(56, -12); ctx.lineTo(63, -10);
        ctx.lineTo(87 - chip, 15); ctx.lineTo(82, 21 + chip);
        ctx.lineTo(33, 31); ctx.lineTo(22, 28 - chip); ctx.lineTo(1, 8);
        ctx.closePath();
        ctx.fillStyle = swatches[(hash >> 6) & 7];
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = .30;
        ctx.fillStyle = mineral;
        ctx.fillRect(-2, -14, 92, 52);
        ctx.restore();
        ctx.strokeStyle = '#38261971';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(6 + chip, 1); ctx.lineTo(56, -11); ctx.lineTo(62, -9);
        ctx.strokeStyle = '#dac09866';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        if (hash % 4 === 0) {
          ctx.beginPath(); ctx.moveTo(70, 20); ctx.lineTo(51, 14 - chip); ctx.lineTo(42 + chip, 16); ctx.lineTo(29, 4 + chip);
          ctx.strokeStyle = '#3d2d2258';
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  patina(ctx, zone) {
    const light = ctx.createRadialGradient(619, 427, 87, 695, 472, 680);
    light.addColorStop(0, zone.tint + '38');
    light.addColorStop(.52, zone.tint + '00');
    light.addColorStop(1, zone.falloff + '72');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 77; i++) {
      const x = (i * 313.21) % WIDTH;
      const y = (i * 137.63) % HEIGHT;
      const radius = 20 + i % 7 * 9;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, radius);
      stain.addColorStop(0, i % 3 ? zone.falloff + '40' : zone.tint + '45');
      stain.addColorStop(1, zone.falloff + '00');
      ctx.fillStyle = stain;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  lighting(ctx, props, time) {
    for (const [, x, y, , , , color] of props) {
      if (!color) continue;
      const radius = 78 + Math.sin(time * 7 + x) * 4 + Math.sin(time * 11) * 2;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, color + '75');
      glow.addColorStop(.45, color + '25');
      glow.addColorStop(1, color + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  object(ctx, prop) {
    const [art, x, y, height, rx, ry] = prop;
    const image = this.load('prop-' + art);
    if (!ready(image)) return;
    const h = Math.abs(height), width = h * image.naturalWidth / image.naturalHeight;
    ctx.save();
    ctx.translate(x, y);
    const horizontal = Math.max(rx ?? 0, width * .43);
    const vertical = Math.max(ry ?? 0, h * .12);
    ctx.save();
    ctx.translate(2, -2); ctx.scale(1, vertical / horizontal);
    const shadow = ctx.createRadialGradient(0, 0, horizontal * .36, 0, 0, horizontal);
    shadow.addColorStop(0, '#130e098a'); shadow.addColorStop(1, '#130e0900');
    ctx.fillStyle = shadow;
    ctx.fillRect(-horizontal, -horizontal, 2 * horizontal, 2 * horizontal);
    ctx.restore();
    if (height < 0) ctx.scale(-1, 1);
    ctx.drawImage(image, -width / 2, -h, width, h);
    ctx.restore();
  }
}

export function renderSurvey(canvas, game) {
  const ctx = canvas.getContext('2d');
  const zone = game.zoneData;
  const { width, height } = canvas;
  const sx = (width - 24) / WIDTH, sy = (height - 20) / HEIGHT;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(12, 10);
  ctx.scale(sx, sy);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [index, [x, y]] of zone.bounds.entries()) {
    if (index) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = zone.tint + '38';
  ctx.strokeStyle = zone.tint + 'ad';
  ctx.lineWidth = 7;
  ctx.fill(); ctx.stroke();

  if (zone.roadPath) {
    ctx.beginPath();
    for (const [index, [x, y]] of zone.roadPath.entries()) {
      if (index) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 25;
    ctx.strokeStyle = '#e7bb822c';
    ctx.stroke();
  }
  ctx.fillStyle = '#251c15';
  ctx.strokeStyle = zone.tint + '84';
  ctx.lineWidth = 4;
  for (const [art, x, y, , rx, ry] of zone.props) {
    if (!rx) continue;
    ctx.beginPath();
    if (['arch', 'hut', 'shop', 'forge', 'cage', 'ironGate', 'coffin', 'barricade', 'tombDoor'].includes(art)) {
      ctx.moveTo(x - rx, y - ry / 3); ctx.lineTo(x + rx * .28, y - ry * 1.35);
      ctx.lineTo(x + rx, y + ry / 3); ctx.lineTo(x - rx * .27, y + ry * 1.23); ctx.closePath();
    } else ctx.ellipse(x, y, rx * .81, ry * 1.19, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  for (const [, x, y] of zone.exits) {
    ctx.strokeStyle = '#e2b575';
    ctx.lineWidth = 5;
    ctx.strokeRect(x - 15, y - 15, 30, 30);
  }
  for (const enemy of game.nearest()) {
    ctx.fillStyle = enemy.pk || enemy.boss ? '#e87863' : '#c6a97a';
    ctx.beginPath(); ctx.ellipse(enemy.x, enemy.y, 10, 12, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff0b1';
  ctx.shadowColor = '#ffd678';
  ctx.shadowBlur = 11;
  ctx.beginPath(); ctx.ellipse(game.player.x, game.player.y, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
