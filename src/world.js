export const WIDTH = 1000;
export const HEIGHT = 612;
export const artUrl = name => './art/' + name + '.webp';

export const classes = {
  warrior: {
    name: '战士', title: '无名刀客', color: '#f0a15d', hp: 220, mp: 90, speed: 183,
    profile: '近身爆发 · 擅长追击', weapon: '缺口重刀',
    skills: [
      { name: '普攻', icon: 'slash', kind: 'strike', range: 88, damage: 23, cooldown: .42, cost: 0 },
      { name: '烈火斩', icon: 'fire', kind: 'strike', range: 104, damage: 63, cooldown: 3.5, cost: 16 },
      { name: '冲锋', icon: 'dash', kind: 'dash', range: 280, damage: 36, cooldown: 5, cost: 13 },
    ],
  },
  mage: {
    name: '法师', title: '雾中术士', color: '#93c7ff', hp: 164, mp: 146, speed: 179,
    profile: '远程雷击 · 可释放护盾', weapon: '雾晶木杖',
    skills: [
      { name: '电矢', icon: 'bolt', kind: 'bolt', range: 210, damage: 19, cooldown: .54, cost: 0 },
      { name: '冰环', icon: 'ice', kind: 'area', range: 238, damage: 53, cooldown: 3.6, cost: 22 },
      { name: '魔法盾', icon: 'shield', kind: 'shield', range: 0, damage: 0, cooldown: 8, cost: 18 },
    ],
  },
  taoist: {
    name: '道士', title: '行符散人', color: '#add57d', hp: 186, mp: 124, speed: 183,
    profile: '持续施毒 · 能自行疗伤', weapon: '行符木剑',
    skills: [
      { name: '符击', icon: 'summon', kind: 'bolt', range: 168, damage: 20, cooldown: .51, cost: 0 },
      { name: '腐骨符', icon: 'poison', kind: 'poison', range: 206, damage: 29, cooldown: 4.4, cost: 18 },
      { name: '回春术', icon: 'heal', kind: 'heal', range: 0, damage: 0, cooldown: 7, cost: 22 },
    ],
  },
};

export const zones = {
  village: {
    name: '村中营地', mark: '村', label: '安全区', tone: 'safe', subtitle: '在篝火边休整，向药铺购买补给。',
    spawn: [480, 510], bounds: [[245, 375], [728, 353], [815, 565], [140, 581]],
    exits: [['plaza', 687, 431, '前往校场']], shop: [497, 385], map: [35, 83],
  },
  plaza: {
    name: '红名村校场', mark: '校', label: '自由 PK 区', tone: 'danger', subtitle: '校场可自由 PK。击败对手会增加罪恶，红名阵亡将掉落装备。',
    spawn: [475, 494], bounds: [[318, 284], [676, 282], [807, 539], [685, 581], [246, 581], [165, 511]],
    exits: [['village', 223, 501, '回营地'], ['field', 682, 449, '去荒野']], map: [56, 64],
  },
  field: {
    name: '村外荒野', mark: '野', label: '刷怪区', tone: 'hunt', subtitle: '猎杀野猪与游荡怪物，拾取金币和装备。',
    spawn: [470, 531], bounds: [[286, 243], [720, 228], [894, 503], [804, 570], [196, 575], [120, 468]],
    exits: [['plaza', 266, 510, '返校场'], ['tomb', 718, 377, '入古墓']], map: [72, 43],
  },
  tomb: {
    name: '骷髅古墓', mark: '墓', label: '刷怪区', tone: 'hunt', subtitle: '古墓的骷髅近战凶猛，掉落更好的装备。',
    spawn: [436, 511], bounds: [[492, 235], [619, 282], [756, 400], [630, 536], [423, 561], [285, 469], [433, 328]],
    exits: [['field', 344, 474, '回荒野'], ['den', 629, 352, '入禁地']], map: [50, 25],
  },
  den: {
    name: '红魔禁地', mark: '魔', label: '首领区', tone: 'danger', subtitle: '躲开地上的红圈，击败红魔猪卫夺取首领战利品。',
    spawn: [500, 536], bounds: [[353, 270], [647, 267], [764, 498], [648, 570], [312, 560], [222, 471]],
    exits: [['tomb', 317, 500, '回古墓']], map: [22, 28],
  },
  prison: {
    name: '红名地牢', mark: '囚', label: '惩罚区', tone: 'danger', subtitle: '击倒两名狱卒或服刑期满，回营地洗去所有罪恶。',
    spawn: [520, 520], bounds: [[466, 250], [635, 267], [698, 538], [586, 575], [319, 565], [358, 439]],
    exits: [],
  },
};

const enemies = {
  duelA: { name: '赤刀客', art: 'warrior', hp: 126, damage: 12, speed: 116, range: 62, size: 87, active: 0, xp: 42, gold: 26, pk: true },
  duelB: { name: '夜行人', art: 'mage', hp: 144, damage: 10, speed: 98, range: 130, size: 84, active: 0, xp: 48, gold: 30, pk: true },
  straw: { name: '稻草妖', art: 'straw', hp: 62, damage: 6, speed: 65, range: 53, size: 70, active: 65, xp: 25, gold: 10 },
  cat: { name: '荒原野猫', art: 'cat', hp: 72, damage: 7, speed: 117, range: 47, size: 46, active: 86, xp: 29, gold: 12 },
  boar: { name: '燎原野猪', art: 'boar', hp: 99, damage: 10, speed: 87, range: 61, size: 55, active: 98, xp: 32, gold: 16 },
  skeleton: { name: '古墓骷髅', art: 'skeleton', hp: 125, damage: 12, speed: 95, range: 55, size: 84, active: 111, xp: 46, gold: 20 },
  boss: { name: '红魔猪卫', art: 'boss', hp: 440, damage: 36, speed: 58, range: 74, size: 137, active: 220, xp: 160, gold: 90, boss: true },
  guard: { name: '白骨狱卒', art: 'skeleton', hp: 72, damage: 6, speed: 87, range: 56, size: 80, active: 122, xp: 10, gold: 0 },
};

const populations = {
  plaza: [['duelA', 527, 422], ['duelB', 406, 365]],
  field: [['straw', 508, 423], ['boar', 600, 408], ['cat', 388, 462], ['straw', 346, 368], ['boar', 660, 497], ['cat', 697, 302], ['boar', 449, 311]],
  tomb: [['skeleton', 478, 422], ['skeleton', 585, 398], ['skeleton', 542, 312], ['skeleton', 662, 441]],
  den: [['boss', 528, 389], ['skeleton', 419, 373], ['skeleton', 633, 426]],
  prison: [['guard', 484, 417], ['guard', 592, 420]],
};

export const contracts = [
  { id: 'hunt', name: '清剿荒野', text: '击败任意小怪', goal: 5, gold: 65 },
  { id: 'pk', name: '校场立威', text: '在 PK 中击败对手', goal: 1, gold: 55 },
  { id: 'boss', name: '红魔悬赏', text: '击败红魔猪卫', goal: 1, gold: 150 },
];

export const gear = [
  { name: '旧铁护手', bonus: 4, color: '#a5ca92', icon: 'shard' },
  { name: '玄骨护腕', bonus: 8, color: '#90bced', icon: 'shard' },
  { name: '赤焰战戒', bonus: 15, color: '#eda350', icon: 'shard' },
];

export function spawnEnemies(zone, time) {
  return (populations[zone] ?? []).map(([type, x, y], index) => ({
    ...enemies[type], id: zone + index, x, y, homeX: x, homeY: y, maxHp: enemies[type].hp,
    lastAttack: time, lastSpecial: time, lastHit: -5, hostile: false, alive: true, face: -1, moving: false,
    spawnAt: 0, poisonUntil: 0, nextPoison: 0, windup: null,
  }));
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function keepInArea(x, y, bounds) {
  let inside = false;
  let closest = [bounds[0][0], bounds[0][1]];
  let best = Infinity;
  for (let i = 0, j = bounds.length - 1; i < bounds.length; j = i++) {
    const [ax, ay] = bounds[j], [bx, by] = bounds[i];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    const abx = bx - ax, aby = by - ay;
    const fraction = clamp(((x - ax) * abx + (y - ay) * aby) / (abx * abx + aby * aby), 0, 1);
    const px = ax + fraction * abx, py = ay + fraction * aby;
    const delta = Math.hypot(px - x, py - y);
    if (delta < best) { best = delta; closest = [px, py]; }
  }
  return inside ? { x, y } : { x: closest[0], y: closest[1] };
}
