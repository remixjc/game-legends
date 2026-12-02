import { gear, supplyNames } from './world.js';

const tables = {
  straw: { supply: .29, gear: .14, area: 'field', items: [0] },
  cat: { supply: .35, gear: .19, area: 'field', items: [0, 0, 3] },
  boar: { supply: .43, gear: .30, area: 'field', items: [0, 3, 3] },
  skeleton: { supply: .36, gear: .29, area: 'tomb', items: [1, 1, 4] },
  elite: { supply: 1, gear: 1, area: 'tomb', items: [4] },
};

export function enemyLoot(enemy, dry, random) {
  const gold = Math.max(1, Math.round(enemy.gold * (.84 + random() * .33)));
  if (enemy.boss) return [{ item: 2 }, { gold }, { supply: 'potion' }, { supply: 'scroll' }];
  if (enemy.pk) return [{ item: enemy.heat >= 60 ? 3 : 0 }, { gold }, { supply: 'potion' }];
  const table = tables[enemy.loot];
  const items = [{ gold }];
  if (!table) return items;
  if (random() < table.supply) items.push({ supply: random() < .65 ? 'potion' : 'mana' });
  if (random() < table.gear || dry[table.area] >= 4) {
    items.unshift({ item: table.items[Math.floor(random() * table.items.length)] });
    dry[table.area] = 0;
  } else dry[table.area]++;
  return items;
}

export function lootLabel(drop) {
  if (drop.item != null) return gear[drop.item].name;
  if (drop.supply) return supplyNames[drop.supply];
  return drop.gold + ' 金币';
}
