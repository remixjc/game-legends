import { equipment, qualities, sellPrice, slots, stats, totalStats } from './equipment.js';
import { dropSources } from './loot.js';
import { artUrl } from './world.js';

const describe = (stat, value) => stats[stat] + ' +' + value + (stat === 'crit' ? '%' : '');
const definitions = Object.entries(slots);

function wornCard(slot, label, game) {
  const item = game.loadout.find(item => equipment[item.base].slot === slot);
  if (!item) {
    const fallback = slot === 'weapon' ? game.role.weapon : '未穿戴';
    return '<article class="worn-card"><span>' + label + '</span><strong>' + fallback + '</strong>' +
      (slot === 'weapon' ? '<small>职业自带</small>' : '') + '</article>';
  }
  const type = equipment[item.base];
  return '<article class="worn-card"><img src="' + artUrl(type.icon) + '" alt=""><span>' + label +
    '</span><strong style="color:' + qualities[type.tier].color + '">' + type.name + '</strong>' +
    (item.affixes.length ? '<small class="premium-label">极品</small>' : '') + '</article>';
}

function equipmentRow(item, current, inCamp) {
  const type = equipment[item.base];
  const quality = qualities[type.tier];
  const worn = item.id === current?.id;
  const base = Object.entries(type.stats).map(([stat, value]) => '<li>' + describe(stat, value) + '</li>').join('');
  const affixes = item.affixes.map(({ stat, value }) => '<li>' + describe(stat, value) + '</li>').join('');
  const price = inCamp && !worn ? '<button class="secondary sell-gear" data-sell="' + item.id +
    '" aria-label="卖出' + type.name + '，' + sellPrice(item) + ' 金币">卖出 · ' + sellPrice(item) + '</button>' : '';
  const changes = current && !worn ? compare(item, current) : '';
  return '<li class="gear-row' + (worn ? ' is-worn' : '') + '"><img src="' + artUrl(type.icon) +
    '" alt="" style="border-color:' + quality.color + '"><div><h3 style="color:' + quality.color + '">' + type.name + '</h3>' +
    '<small class="gear-quality">' + quality.name + (worn ? ' · 已穿戴' : '') + '</small>' +
    '<ul class="gear-values" aria-label="基础属性">' + base + '</ul>' +
    (affixes ? '<div class="affix-line"><small class="premium-label">极品</small><ul class="gear-values" aria-label="极品词条">' + affixes + '</ul></div>' : '') +
    changes + '</div><div class="gear-actions"><button class="secondary" data-equip="' + item.id +
    '" aria-label="' + (worn ? '卸下' : '穿戴') + type.name + '">' + (worn ? '卸下' : '穿戴') + '</button>' + price + '</div></li>';
}

function compare(newItem, current) {
  const next = totalStats([newItem]), prior = totalStats([current]);
  const changes = Object.keys(stats).flatMap(stat => {
    const amount = next[stat] - prior[stat];
    return amount ? ['<span class="' + (amount > 0 ? 'gear-gain' : 'gear-loss') + '">' +
      stats[stat] + ' ' + (amount > 0 ? '+' : '−') + Math.abs(amount) +
      (stat === 'crit' ? '%' : '') + '</span>'] : [];
  });
  return '<div class="gear-difference" aria-label="替换当前装备的变化">' +
    (changes.length ? '替换后 ' + changes.join(' ') : '替换后属性相同') + '</div>';
}

export function inventoryHtml(game, tab, supplies) {
  const p = game.player;
  const current = game.loadout.find(item => equipment[item.base].slot === tab);
  const items = p.bag.filter(item => equipment[item.base].slot === tab && item !== current).reverse();
  if (current) items.unshift(current);
  const tabs = definitions.map(([id, label]) => '<button class="secondary" type="button" data-gear-tab="' + id +
    '" aria-pressed="' + (id === tab) + '">' + label + '</button>').join('');
  const totals = Object.entries(game.bonuses).map(([stat, value]) => '<div><dt>' + stats[stat] + '</dt><dd>+' + value +
    (stat === 'crit' ? '%' : '') + '</dd></div>').join('');
  return '<div class="gear-summary"><p>' + p.gold + ' 金币 <span>·</span> ' + p.level + ' 级 <span>·</span> 经验 ' +
    p.xp + ' / ' + game.nextLevel + '</p><button class="secondary" data-open="loot">掉落图鉴</button></div>' +
    '<section aria-label="已穿戴装备" class="worn-grid">' + definitions.map(([slot, label]) => wornCard(slot, label, game)).join('') + '</section>' +
    '<dl class="gear-totals" aria-label="装备提供的属性">' + totals + '</dl>' +
    '<div class="bag-tabs" role="group" aria-label="装备部位">' + tabs + '</div>' +
    (p.heat >= 60 ? '<p class="gear-risk">红名阵亡会随机爆出一件当前穿戴的装备。</p>' : '') +
    '<p class="gear-lock" hidden>交战或服刑期间无法更换装备。</p>' +
    (items.length ? '<ul class="inventory-list" aria-label="' + slots[tab] + '">' + items.map(item => equipmentRow(item, current, game.zone === 'village')).join('') + '</ul>'
      : '<p class="inventory-empty">行囊里还没有' + slots[tab] + '。在掉落图鉴里可以查看来源。</p>') +
    '<div class="inventory-supplies" aria-label="随身补给">' + supplies.map(({ id, name }) =>
      '<span title="' + name + '"><img src="' + artUrl(id) + '" alt="">' + name + ' ×' + p[id] + '</span>').join('') + '</div>';
}

export function lootHtml() {
  const grades = ['普通', '精英', '首领'];
  const headings = { 普通: '普通怪', 精英: '古墓精英', 首领: '首领' };
  const note = { 普通: '多数击杀掉金币，装备也可能带极品词条。', 精英: '每次击杀掉一件精英专属装备。', 首领: '每次击杀掉一件红魔专属装备。' };
  return '<button class="secondary inventory-back" data-open="bag">‹ 返回行囊</button>' +
    grades.map(grade => '<section class="loot-tier"><h3>' + headings[grade] + '</h3><p>' + note[grade] + '</p><ul>' +
      dropSources.filter(source => source.grade === grade).map(source => '<li><img src="' + artUrl(source.icon) +
        '" alt=""><div><strong>' + source.name + '</strong><small>' + source.area + '</small><div class="loot-names">' +
        source.items.map(base => '<span style="color:' + qualities[equipment[base].tier].color + '">' +
          equipment[base].name + '</span>').join('') + '</div></div></li>').join('') + '</ul></section>').join('');
}
