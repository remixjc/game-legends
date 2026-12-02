export const slots = { weapon: '武器', armor: '防具', jewelry: '首饰' };
export const qualities = {
  fine: { name: '精良', color: '#b4d398' },
  rare: { name: '稀有', color: '#9bc9ff' },
  relic: { name: '珍品', color: '#ffc56c' },
};
export const stats = { attack: '攻击', defense: '防御', health: '生命', mana: '法力', crit: '暴击' };

export const equipment = {
  'rust-edge': { name: '荒野断锋', slot: 'weapon', tier: 'fine', icon: 'rust-edge', stats: { attack: 6 } },
  'hide-coat': { name: '硬皮护甲', slot: 'armor', tier: 'fine', icon: 'hide-coat', stats: { defense: 4, health: 12 } },
  'amber-band': { name: '猎手铜戒', slot: 'jewelry', tier: 'fine', icon: 'amber-band', stats: { crit: 6 } },
  'bone-edge': { name: '古墓骨刃', slot: 'weapon', tier: 'rare', icon: 'bone-edge', stats: { attack: 11 } },
  'bone-mail': { name: '守陵骨甲', slot: 'armor', tier: 'rare', icon: 'bone-mail', stats: { defense: 8, health: 16 } },
  'spirit-beads': { name: '幽魂念珠', slot: 'jewelry', tier: 'rare', icon: 'spirit-beads', stats: { crit: 9, mana: 14 } },
  'ember-blade': { name: '红魔断刃', slot: 'weapon', tier: 'relic', icon: 'ember-blade', stats: { attack: 17 } },
  'ember-plate': { name: '红魔战甲', slot: 'armor', tier: 'relic', icon: 'ember-plate', stats: { defense: 11, health: 32 } },
  'ember-ring': { name: '赤焰战戒', slot: 'jewelry', tier: 'relic', icon: 'ring', stats: { attack: 8, crit: 10, mana: 15 } },
  'old-gauntlet': { name: '旧铁护手', slot: 'armor', tier: 'fine', icon: 'iron', stats: { attack: 4 } },
  'bone-bracer': { name: '玄骨护腕', slot: 'armor', tier: 'rare', icon: 'bone', stats: { attack: 8 } },
  'bronze-charm': { name: '赤铜护符', slot: 'jewelry', tier: 'fine', icon: 'charm', stats: { attack: 6 } },
  'tomb-ring': { name: '镇墓骨戒', slot: 'jewelry', tier: 'rare', icon: 'relic', stats: { attack: 11 } },
};

const legacy = ['old-gauntlet', 'bone-bracer', 'ember-ring', 'bronze-charm', 'tomb-ring'];
const legacyRing = { stat: 'attack', value: 7 };
const uncommonRolls = {
  weapon: ['attack', 'crit', 'mana'],
  armor: ['defense', 'health', 'mana'],
  jewelry: ['crit', 'health', 'mana', 'attack'],
};
const bounds = {
  fine: { attack: [2, 5], defense: [2, 5], health: [8, 20], mana: [8, 19], crit: [3, 8] },
  rare: { attack: [3, 7], defense: [3, 6], health: [12, 25], mana: [12, 25], crit: [4, 10] },
  relic: { attack: [4, 8], defense: [4, 8], health: [16, 33], mana: [16, 30], crit: [5, 12] },
};
const rollRates = {
  fine: [.41, .09],
  rare: [.58, .17],
  relic: [.76, .29],
};
const tierPrices = { fine: 19, rare: 42, relic: 80 };
const pick = (values, random) => values[Math.floor(random() * values.length)];

export function createItem(base, random = Math.random) {
  const type = equipment[base];
  const available = [...uncommonRolls[type.slot]];
  const [one, two] = rollRates[type.tier];
  const roll = random();
  const count = roll < two ? 2 : roll < one ? 1 : 0;
  const affixes = [];
  for (let i = 0; i < count; i++) {
    const stat = pick(available, random);
    available.splice(available.indexOf(stat), 1);
    const [min, max] = bounds[type.tier][stat];
    affixes.push({ stat, value: min + Math.floor(random() * (max - min + 1)) });
  }
  return { id: crypto.randomUUID(), base, affixes };
}

export function cleanItem(value) {
  if (!value || typeof value.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(value.id) ||
      typeof value.base !== 'string' || !Object.hasOwn(equipment, value.base) ||
      !Array.isArray(value.affixes) || value.affixes.length > 2) return null;
  const type = equipment[value.base];
  const affixes = [];
  for (const entry of value.affixes) {
    const stat = entry?.stat, amount = entry?.value;
    if (!uncommonRolls[type.slot].includes(stat) || affixes.some(other => other.stat === stat)) return null;
    const [min, max] = bounds[type.tier][stat];
    if (!Number.isInteger(amount) || amount < min || amount > max) return null;
    affixes.push({ stat, value: amount });
  }
  return { id: value.id, base: value.base, affixes };
}

export function restoreEquipment(saved) {
  const oldIds = new Map();
  const bag = [];
  const used = new Set();
  for (const data of Array.isArray(saved.bag) ? saved.bag : []) {
    let item = cleanItem(data);
    if (Number.isInteger(data) && legacy[data] && !oldIds.has(data)) {
      item = { id: crypto.randomUUID(), base: legacy[data], affixes: data === 2 ? [legacyRing] : [] };
      oldIds.set(data, item.id);
    }
    if (item && !used.has(item.id)) {
      used.add(item.id);
      bag.push(item);
    }
  }
  const equipped = Object.fromEntries(Object.keys(slots).map(slot => [slot, null]));
  const source = saved.equipped;
  if (Number.isInteger(source)) {
    const current = bag.find(item => item.id === oldIds.get(source));
    if (current) equipped[equipment[current.base].slot] = current.id;
  } else if (source && typeof source === 'object') {
    for (const slot of Object.keys(slots)) {
      const item = bag.find(item => item.id === source[slot] && equipment[item.base].slot === slot);
      if (item) equipped[slot] = item.id;
    }
  }
  return { bag, equipped };
}

export function wearing(bag, equipped) {
  return bag.filter(item => equipped[equipment[item.base].slot] === item.id);
}

export function totalStats(items) {
  const totals = { attack: 0, defense: 0, health: 0, mana: 0, crit: 0 };
  for (const item of items) {
    for (const [stat, value] of Object.entries(equipment[item.base].stats)) totals[stat] += value;
    for (const { stat, value } of item.affixes) totals[stat] += value;
  }
  totals.crit = Math.min(50, totals.crit);
  return totals;
}

export function cleanLoadout(value) {
  const items = [];
  const occupied = new Set();
  for (const raw of Array.isArray(value) ? value.slice(0, 3) : []) {
    const item = cleanItem(raw);
    if (!item) continue;
    const slot = equipment[item.base].slot;
    if (occupied.has(slot) || items.some(worn => worn.id === item.id)) continue;
    occupied.add(slot);
    items.push(item);
  }
  return items;
}

export function sameItem(a, b) {
  return a.id === b.id && a.base === b.base && a.affixes.length === b.affixes.length &&
    a.affixes.every((entry, i) => entry.stat === b.affixes[i].stat && entry.value === b.affixes[i].value);
}

export function sellPrice(item) {
  return tierPrices[equipment[item.base].tier] + item.affixes.length * 12;
}

export function attackRoll(skill, level, bonuses, duel, random) {
  const levelBonus = Math.max(0, level - 1) * 2;
  const critical = bonuses.crit > 0 && random() * 100 < bonuses.crit;
  const power = skill.damage + (duel ? Math.min(12, levelBonus) : levelBonus) + bonuses.attack;
  return { amount: critical ? Math.round(power * 1.5) : power, critical };
}
