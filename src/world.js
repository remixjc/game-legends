import { maps } from './maps.js';
export { WIDTH, HEIGHT } from './maps.js';
export const artUrl = name => './art/' + name + '.webp';

export const classes = {
  warrior: {
    name: '战士', title: '无名刀客', color: '#f0a15d', hp: 220, mp: 90, speed: 183,
    profile: '近身爆发 · 擅长追击', weapon: '缺口重刀',
    skills: [
      { name: '普攻', icon: 'slash', kind: 'strike', range: 76, damage: 25, cooldown: .59, cost: 0 },
      { name: '烈火斩', icon: 'fire', kind: 'cleave', range: 90, damage: 63, cooldown: 4.4, cost: 16 },
      { name: '冲锋', icon: 'dash', kind: 'dash', range: 222, damage: 28, cooldown: 6.5, cost: 13 },
    ],
  },
  mage: {
    name: '法师', title: '雾中术士', color: '#93c7ff', hp: 164, mp: 146, speed: 179,
    profile: '远程雷击 · 可释放护盾', weapon: '雾晶木杖',
    skills: [
      { name: '电矢', icon: 'bolt', kind: 'bolt', range: 196, damage: 22, cooldown: .67, cost: 0 },
      { name: '冰环', icon: 'ice', kind: 'area', range: 222, damage: 52, cooldown: 4.3, cost: 22 },
      { name: '魔法盾', icon: 'shield', kind: 'shield', range: 0, damage: 0, cooldown: 8, cost: 18 },
    ],
  },
  taoist: {
    name: '道士', title: '行符散人', color: '#add57d', hp: 186, mp: 124, speed: 183,
    profile: '持续施毒 · 能自行疗伤', weapon: '行符木剑',
    skills: [
      { name: '符击', icon: 'summon', kind: 'bolt', range: 157, damage: 23, cooldown: .64, cost: 0 },
      { name: '腐骨符', icon: 'poison', kind: 'poison', range: 193, damage: 30, cooldown: 4.6, cost: 18 },
      { name: '回春术', icon: 'heal', kind: 'heal', range: 0, damage: 0, cooldown: 7, cost: 22 },
    ],
  },
};

export const zones = {
  village: {
    name: '村中营地', mark: '村', label: '安全区', tone: 'safe', subtitle: '在篝火边休整，向药铺购买补给。',
    ...maps.village, spawn: [480, 510],
    exits: [['plaza', 936, 500, '前往校场']], shop: [535, 422], map: [35, 83],
  },
  plaza: {
    name: '红名村校场', mark: '校', label: '自由 PK 区', tone: 'danger', subtitle: '先攻白名会染罪，反击与讨伐红名免罪。红名阵亡会爆装备。',
    ...maps.plaza, spawn: [475, 494],
    exits: [['village', 204, 569, '回营地'], ['field', 1098, 312, '去荒野']], map: [56, 64],
  },
  field: {
    name: '村外荒野', mark: '野', label: '刷怪区', tone: 'hunt', subtitle: '击杀小怪刷金币和补给，野猪更容易掉装备。',
    ...maps.field, spawn: [470, 531],
    exits: [['plaza', 229, 583, '返校场'], ['tomb', 1218, 339, '入古墓']], map: [72, 43],
  },
  tomb: {
    name: '骷髅古墓', mark: '墓', label: '刷怪区', tone: 'hunt', subtitle: '骨卫和骷髅一同巡游。古墓装备掉率更高，精英必掉装备。',
    ...maps.tomb, spawn: [436, 511],
    exits: [['field', 329, 476, '回荒野'], ['den', 1140, 377, '入禁地']], map: [50, 25],
  },
  den: {
    name: '红魔禁地', mark: '魔', label: '首领区', tone: 'danger', subtitle: '躲开地上的红圈，击败红魔猪卫夺取首领战利品。',
    ...maps.den, spawn: [500, 536],
    exits: [['tomb', 308, 518, '回古墓']], map: [22, 28],
  },
  prison: {
    name: '红名地牢', mark: '囚', label: '惩罚区', tone: 'danger', subtitle: '击倒两名狱卒或服刑期满，回营地洗去所有罪恶。',
    ...maps.prison, spawn: [520, 520],
    exits: [],
  },
};

const enemies = {
  duelA: { name: '赤刀客', art: 'warrior', hp: 162, damage: 17, speed: 143, range: 63, size: 87, active: 0, xp: 42, gold: 26, pk: true, heat: 0 },
  duelB: { name: '夜行人', art: 'mage', hp: 186, damage: 19, speed: 125, range: 145, size: 84, active: 134, xp: 48, gold: 34, pk: true, heat: 76 },
  straw: { name: '稻草妖', art: 'straw', hp: 48, damage: 7, speed: 65, range: 53, size: 70, active: 65, xp: 25, gold: 9, loot: 'straw' },
  cat: { name: '荒原野猫', art: 'cat', hp: 66, damage: 8, speed: 117, range: 47, size: 46, active: 86, xp: 29, gold: 12, loot: 'cat' },
  boar: { name: '燎原野猪', art: 'boar', hp: 94, damage: 11, speed: 87, range: 61, size: 55, active: 98, xp: 32, gold: 16, loot: 'boar' },
  skeleton: { name: '古墓骷髅', art: 'skeleton', hp: 125, damage: 12, speed: 95, range: 55, size: 84, active: 111, xp: 46, gold: 24, loot: 'skeleton' },
  elite: { name: '骸骨卫长', art: 'skeleton', hp: 218, damage: 20, speed: 106, range: 66, size: 100, active: 117, xp: 86, gold: 52, elite: true, loot: 'elite' },
  boss: { name: '红魔猪卫', art: 'boss', hp: 440, damage: 36, speed: 58, range: 74, size: 137, active: 220, xp: 160, gold: 90, boss: true },
  guard: { name: '白骨狱卒', art: 'skeleton', hp: 72, damage: 6, speed: 87, range: 56, size: 80, active: 122, xp: 10, gold: 0 },
};

const populations = {
  plaza: [['duelA', 528, 431], ['duelB', 406, 365]],
  field: [['straw', 508, 423], ['boar', 600, 408], ['cat', 388, 462], ['straw', 346, 368], ['boar', 660, 497], ['cat', 697, 302], ['boar', 488, 319], ['cat', 975, 446], ['straw', 1134, 436], ['boar', 1140, 602], ['cat', 849, 655]],
  tomb: [['skeleton', 478, 422], ['skeleton', 585, 398], ['skeleton', 542, 312], ['skeleton', 662, 441], ['elite', 964, 425], ['skeleton', 1085, 570]],
  den: [['boss', 528, 389], ['skeleton', 419, 373], ['skeleton', 633, 426]],
  prison: [['guard', 484, 417], ['guard', 592, 420]],
};

export const contracts = [
  { id: 'hunt', name: '清剿荒野', text: '击败任意小怪', goal: 5, gold: 65 },
  { id: 'pk', name: '校场立威', text: '在 PK 中击败对手', goal: 1, gold: 55 },
  { id: 'boss', name: '红魔悬赏', text: '击败红魔猪卫', goal: 1, gold: 150 },
];

export const gear = [
  { name: '旧铁护手', bonus: 4, color: '#b4d398', icon: 'iron', quality: '精良' },
  { name: '玄骨护腕', bonus: 8, color: '#9bc9ff', icon: 'bone', quality: '稀有' },
  { name: '赤焰战戒', bonus: 15, color: '#ffc56c', icon: 'ring', quality: '珍品' },
  { name: '赤铜护符', bonus: 6, color: '#add28f', icon: 'charm', quality: '精良' },
  { name: '镇墓骨戒', bonus: 11, color: '#a6c8ff', icon: 'relic', quality: '稀有' },
];

export function attackPower(skill, level, equipped, duel = false) {
  const levelBonus = Math.max(0, level - 1) * 2;
  const equipmentBonus = gear[equipped]?.bonus ?? 0;
  return skill.damage + (duel ? Math.min(12, levelBonus) : levelBonus) + equipmentBonus;
}

export const supplyNames = { potion: '金创药', mana: '魔法药', scroll: '回城卷' };
export const medicine = {
  potion: { total: 72, ticks: 4, interval: .55, cooldown: 4.4 },
  mana: { total: 60, ticks: 3, interval: .48, cooldown: 3.4 },
};

export function spawnEnemies(zone, time) {
  return (populations[zone] ?? []).map(([type, x, y], index) => ({
    ...enemies[type], id: zone + index, x, y, homeX: x, homeY: y, maxHp: enemies[type].hp,
    lastAttack: time, lastSpecial: time, lastHit: -5, hostile: false, alive: true, face: -1, facing: 5, moving: false, stride: 0,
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
