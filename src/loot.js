import { createItem, equipment } from './equipment.js';
import { supplyNames } from './world.js';

export const dropSources = [
  { key: 'straw', grade: '普通', name: '稻草妖', area: '荒野', icon: 'straw', items: ['rust-edge'], gear: .23, supply: .29, pity: 'field' },
  { key: 'cat', grade: '普通', name: '荒原野猫', area: '荒野', icon: 'cat', items: ['amber-band'], gear: .27, supply: .35, pity: 'field' },
  { key: 'boar', grade: '普通', name: '燎原野猪', area: '荒野', icon: 'boar', items: ['hide-coat'], gear: .35, supply: .43, pity: 'field' },
  { key: 'skeleton', grade: '普通', name: '古墓骷髅', area: '古墓', icon: 'skeleton', items: ['bone-bracer', 'tomb-ring'], gear: .19, supply: .36, pity: 'tomb' },
  { key: 'elite', grade: '精英', name: '骸骨卫长', area: '古墓', icon: 'skeleton', items: ['bone-edge', 'bone-mail', 'spirit-beads'], gear: 1, supply: 1 },
  { key: 'boss', grade: '首领', name: '红魔猪卫', area: '禁地', icon: 'boss', items: ['ember-blade', 'ember-plate', 'ember-ring'], gear: 1, supply: 1 },
];

const tables = Object.fromEntries(dropSources.map(source => [source.key, source]));

export function enemyLoot(enemy, dry, random) {
  const gold = Math.max(1, Math.round(enemy.gold * (.84 + random() * .33)));
  if (enemy.pk) return [{ item: createItem(enemy.heat >= 60 ? 'bronze-charm' : 'old-gauntlet', random) }, { gold }, { supply: 'potion' }];
  const table = tables[enemy.boss ? 'boss' : enemy.loot];
  const drops = [{ gold }];
  if (!table) return drops;
  if (enemy.boss) drops.push({ supply: 'potion' }, { supply: 'scroll' });
  else if (random() < table.supply) drops.push({ supply: random() < .65 ? 'potion' : 'mana' });
  if (random() < table.gear || table.pity && dry[table.pity] >= 4) {
    const base = table.items[Math.floor(random() * table.items.length)];
    drops.unshift({ item: createItem(base, random) });
    if (table.pity) dry[table.pity] = 0;
  } else if (table.pity) dry[table.pity]++;
  return drops;
}

export function lootLabel(drop, mark = false) {
  if (drop.item) return (mark && drop.item.affixes.length ? '极品 · ' : '') + equipment[drop.item.base].name;
  if (drop.supply) return supplyNames[drop.supply];
  return drop.gold + ' 金币';
}
