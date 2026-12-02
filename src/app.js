import { Game } from './game.js';
import { Battlefield } from './render.js';
import { FALL_TIME } from './motion.js';
import { renderSurvey } from './scenery.js';
import { inventoryHtml, lootHtml } from './inventory.js';
import { equipment, slots } from './equipment.js';
import { artUrl, classes, contracts, medicine, zones, clamp } from './world.js';

const storageKey = 'redname-village-v1';
function load() {
  try { return JSON.parse(localStorage.getItem(storageKey)) ?? {}; }
  catch { return {}; }
}
const game = new Game(load());
const get = id => document.getElementById(id);
const canvas = get('battlefield');
const battlefield = new Battlefield(canvas, game);
const dialog = get('dialog');
const dialogBody = get('dialog-body');
const pressed = new Set();
const supplies = [
  { id: 'potion', name: '金创药', key: '3', price: 12, description: '分 4 次恢复 72 点生命' },
  { id: 'mana', name: '魔法药', key: '4', price: 10, description: '分 3 次恢复 60 点法力' },
  { id: 'scroll', name: '回城卷', key: 'R', price: 18, description: '脱离战斗后回营地' },
];
const skillKeys = ['空格', '1', '2'];
const labels = { village: '营地', plaza: '校场', field: '荒野', tomb: '古墓', den: '禁地' };
const titles = { guide: '玩法', roles: '三门职业', bag: '随身行囊', loot: '掉落图鉴', shop: '营地药铺', online: '好友 PK' };
const routeButtons = new Map();
const inviteParam = new URLSearchParams(location.search).get('pk');
let activeDialog = null;
let gearTab = 'weapon';
let online = { phase: 'idle', message: '', code: '', join: inviteParam ?? '' };
let session;
let soundOn = false;
let audio;
let savedState;
let lastActionSig;
let lastZone;
let lastKind;
let lastEvent;
let lastContract;
let lastUi = -1;
let lastSave = -3;
let mapView = 'local';
let heldPointer = null;
let lastPointerType = '';

function save() {
  const encoded = JSON.stringify(game.snapshot());
  if (encoded === savedState) return;
  try { localStorage.setItem(storageKey, encoded); savedState = encoded; }
  catch { /* Continue playing when storage is unavailable. */ }
}
window.addEventListener('pagehide', save);
game.onInventoryChange = save;

const routes = get('routes'), map = routes.querySelector('canvas'), mapCtx = map.getContext('2d');
mapCtx.lineWidth = 2;
mapCtx.strokeStyle = '#d8a67570';
mapCtx.setLineDash([6, 7]);
mapCtx.beginPath();
for (const [index, name] of Object.keys(labels).entries()) {
  const [x, y] = zones[name].map;
  const marker = document.createElement('button');
  marker.className = 'route-node';
  marker.type = 'button';
  marker.dataset.zone = name;
  marker.dataset.tone = zones[name].tone;
  marker.style.left = x + '%';
  marker.style.top = (y - 4) + '%';
  marker.innerHTML = '<i aria-hidden="true">' + zones[name].mark + '</i><span>' + labels[name] + '</span>';
  marker.setAttribute('aria-label', zones[name].name);
  marker.title = zones[name].name;
  routes.append(marker);
  routeButtons.set(name, marker);
  mapCtx[index ? 'lineTo' : 'moveTo'](map.width * x / 100, map.height * (y - 4) / 100);
}
mapCtx.stroke();

function renderMeter(id, value, max, echo = value) {
  const node = get(id), whole = Math.ceil(value);
  node.style.setProperty('--fill', clamp(value / max * 100, 0, 100) + '%');
  node.style.setProperty('--echo', clamp(echo / max * 100, 0, 100) + '%');
  node.setAttribute('aria-valuenow', whole);
  node.setAttribute('aria-valuemax', max);
  replaceText(node.querySelector('span'), whole + ' / ' + max);
}

function replaceText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function buttonItem(icon, name, key, data, extra = '') {
  return '<button type="button" class="hotkey" ' + data + '><img src="' + artUrl(icon) + '" alt=""><span><b>' +
    name + '</b>' + extra + '</span><kbd>' + key + '</kbd></button>';
}

function refresh() {
  const p = game.player, role = game.role, target = game.target, zone = zones[game.zone];
  if (p.dead && dialog.open) dialog.close();
  if (activeDialog === 'bag') updateInventoryLock();
  if (mapView === 'local') renderSurvey(get('survey'), game);
  if (game.zone !== lastZone) {
    lastZone = game.zone;
    get('zone-name').textContent = zone.name;
    get('zone-badge').textContent = zone.label;
    get('zone-badge').dataset.tone = zone.tone;
    get('zone-note').textContent = zone.subtitle;
    get('map-current').textContent = zone.name;
    for (const [name, button] of routeButtons) button.setAttribute('aria-current', name === game.zone ? 'true' : 'false');
    document.querySelector('.shop-link').hidden = game.zone !== 'village';
    if (activeDialog === 'shop' && game.zone !== 'village') dialog.close();
  }
  if (p.kind !== lastKind) {
    lastKind = p.kind;
    get('portrait').src = artUrl(p.kind + '-head');
    get('player-name').textContent = role.title;
    get('skills').innerHTML = role.skills.map((skill, i) => buttonItem(skill.icon, skill.name, skillKeys[i],
      'data-skill="' + i + '"', '<i class="quantity">' + (skill.cost ? skill.cost + ' 法力' : '无消耗') +
      '</i>').replace('</button>', '<span class="cooldown" aria-hidden="true"><span></span></span></button>')).join('');
  }
  const sig = supplies.map(item => p[item.id]).join('|');
  if (sig !== lastActionSig) {
    if (lastActionSig == null) get('items').innerHTML = supplies.map(({ id, name, key }) => buttonItem(
      id, name, key, 'data-item="' + id + '"', '<i class="quantity" data-quantity="' + id + '"></i>').replace('</button>', '<span class="cooldown" aria-hidden="true"><span></span></span></button>')).join('');
    lastActionSig = sig;
    for (const { id, name } of supplies) {
      const quantity = get('items').querySelector('[data-quantity="' + id + '"]');
      quantity.textContent = '×' + p[id];
      quantity.closest('button').setAttribute('aria-label', name + '，剩余 ' + p[id]);
    }
  }
  replaceText(get('role-level'), role.name + ' · ' + p.level + ' 级');
  renderMeter('hp', p.hp, game.maxHp, p.hpEcho ?? p.hp);
  renderMeter('mp', p.mp, game.maxMp);
  const nameStatus = get('name-status');
  const status = game.status;
  nameStatus.dataset.tone = { '红名': 'red', '黄名': 'yellow', '白名': 'white' }[status];
  replaceText(nameStatus.querySelector('b'), status);
  replaceText(nameStatus.querySelector('span'), '罪恶 ' + p.heat);
  const combat = get('combat-status');
  const seconds = Math.ceil(Math.max(0, game.pvpUntil - game.time));
  combat.hidden = !seconds || game.zone !== 'plaza' || p.dead;
  if (!combat.hidden) replaceText(combat, 'PK 脱战 ' + seconds + ' 秒');
  const drinkButtons = get('items').querySelectorAll('button');
  for (const [index, button] of [...drinkButtons].entries()) {
    const id = supplies[index].id;
    const dose = game.medicine[id];
    const remaining = Math.max(0, (dose?.until ?? 0) - game.time);
    const mask = button.querySelector('.cooldown');
    mask.style.setProperty('--cool', (dose ? remaining / medicine[id].cooldown * 100 : 0) + '%');
    replaceText(mask.firstElementChild, remaining ? remaining.toFixed(1) : '');
  }

  get('target-frame').hidden = !target?.alive || p.dead;
  if (!get('target-frame').hidden) {
    const status = target.heat >= 60 ? '红名' : target.heat >= 25 ? '黄名' : '白名';
    const type = target.pk ? (target.remote ? '好友 PK · ' : '校场 · ') + status : target.boss ? '首领' : target.elite ? '精英' : '怪物';
    replaceText(get('target-kind'), type);
    replaceText(get('target-name'), target.name);
    renderMeter('target-hp', target.hp, target.maxHp, target.hpEcho ?? target.hp);
  }
  get('prison-timer').hidden = game.zone !== 'prison';
  if (game.zone === 'prison') replaceText(get('prison-timer'),
    '服刑 ' + Math.max(0, Math.ceil(game.prisonUntil - game.time)) + ' 秒 · 狱卒 ' + game.prisonKills + '/2');
  get('death').hidden = !p.dead || game.time - p.deathAt < FALL_TIME + .18;
  if (p.dead) replaceText(get('death-detail'), game.deathPrison ? '你将被送往红名地牢。' : '你将在营地篝火旁复活。');
  get('toast').hidden = !game.notice || game.notice.until < game.time || p.dead;
  if (!get('toast').hidden) replaceText(get('toast'), game.notice.message);

  for (const [index, node] of [...get('skills').querySelectorAll('.cooldown')].entries()) {
    const remaining = Math.max(0, game.cooldowns[index] - game.time);
    node.style.setProperty('--cool', remaining / role.skills[index].cooldown * 100 + '%');
    replaceText(node.firstElementChild, index && remaining ? remaining.toFixed(1) : '');
  }
  const contractSig = JSON.stringify([p.counts, p.claimed]);
  if (contractSig !== lastContract) {
    lastContract = contractSig;
    get('bounty-count').textContent = Object.values(p.claimed).filter(Boolean).length + ' / ' + contracts.length + ' 已领';
    get('contracts').innerHTML = contracts.map(({ id, name, text, goal, gold }, i) => {
      const progress = Math.min(p.counts[id], goal);
      const status = p.claimed[id] ? '<output>已领</output>' : progress === goal ?
        '<button type="button" data-claim="' + id + '" aria-label="领取' + name + '悬赏">领取</button>' :
        '<output>' + progress + '/' + goal + '</output>';
      return '<article class="contract"><img src="' + artUrl(['shard', 'slash', 'fire'][i]) +
        '" alt=""><div><strong>' + name + '</strong><small>' + text + ' · ' + gold + ' 金币</small></div>' + status + '</article>';
    }).join('');
  }
  if (game.events[0] !== lastEvent) {
    lastEvent = game.events[0];
    get('journal').replaceChildren(...game.events.slice(0, 4).map(event => {
      const node = document.createElement('li');
      node.dataset.tone = event.tone;
      node.textContent = event.message;
      return node;
    }));
  }
}

function dialogRow(icon, name, description, button = '') {
  return '<div class="dialog-row"><img src="' + artUrl(icon) + '" alt=""><div><strong>' + name +
    '</strong><small>' + description + '</small></div>' + button + '</div>';
}

function renderDialog() {
  if (!activeDialog) return;
  get('dialog-title').textContent = titles[activeDialog];
  const p = game.player;
  if (activeDialog === 'guide') {
    dialogBody.innerHTML = '<ol class="guide"><li><b>走路与跑步</b>　单击地面行走，按住左键可持续寻路，右键跑步。WASD 和方向键也可移动，按住 Shift 加速。触屏轻触地面即可行走。</li>' +
      '<li><b>追击与站桩</b>　点击敌人会追击并普攻。Shift + 左键可原地攻击，1、2 或 F1、F2 释放技能，空格普攻。聚焦战场后按 Tab 换目标，Esc 停止并退出战场焦点。</li>' +
      '<li><b>过图与补给</b>　点路牌或在行路图选目标，角色会走到出口；点药铺走近交易。E 拾取，3、4 喝药，R 脱战后回营地。金币、补给和装备分开掉落，E 优先拾取近处装备。红蓝药分段恢复，喝药后有冷却。</li>' +
      '<li><b>红名</b>　先打白名会加罪恶；反击或讨伐黄名、红名免罪。罪恶达到 60 会变红名。交战后需脱战才能出校场。红名阵亡时随机爆出一件穿戴装备，保留极品词条。未穿戴装备时掉金币。服刑结束后洗白。</li>' +
      '<li><b>好友 PK</b>　邀请好友进入同一校场。单人模式的校场对手由电脑控制。</li></ol>';
  } else if (activeDialog === 'roles') {
    dialogBody.innerHTML = '<p>三门职业共享等级、金币和行囊。切换职业需要脱离战斗。</p>' +
      Object.entries(classes).map(([id, role]) => dialogRow(id + '-head', role.name, role.profile,
      '<button class="secondary" data-role="' + id + '"' + (p.kind === id ? ' disabled' : '') + '>' +
      (p.kind === id ? '当前职业' : '选择' + role.name) + '</button>')).join('');
  } else if (activeDialog === 'bag') {
    dialogBody.innerHTML = inventoryHtml(game, gearTab, supplies);
    updateInventoryLock();
  } else if (activeDialog === 'loot') {
    dialogBody.innerHTML = lootHtml();
  } else if (activeDialog === 'shop') {
    dialogBody.innerHTML = '<p>持有 ' + p.gold + ' 金币。在营地休息会恢复生命和法力。</p>' +
      supplies.map(({ id, name, price, description }) => dialogRow(id, name, description + ' · 持有 ' + p[id],
      '<button class="secondary" data-buy="' + id + '"' + (p.gold < price || p[id] >= 99 ? ' disabled' : '') + '>购买 · ' + price + '</button>')).join('');
  } else renderOnline();
}

function updateInventoryLock() {
  const lock = dialogBody.querySelector('.gear-lock');
  const allowed = game.canChangeGear;
  if (!lock) return;
  if (lock.hidden === allowed) return;
  lock.hidden = allowed;
  for (const button of dialogBody.querySelectorAll('[data-equip]')) button.disabled = !allowed;
}

function rerenderBag(focus) {
  const scroll = dialog.scrollTop;
  renderDialog();
  (dialogBody.querySelector(focus) ?? dialogBody.querySelector('[aria-pressed="true"]'))?.focus({ preventScroll: true });
  dialog.scrollTop = scroll;
}

function openDialog(name) {
  if (name === 'shop' && game.zone !== 'village') return;
  if (game.player.dead) return;
  pressed.clear();
  heldPointer = null;
  if (name === 'bag' && !dialog.open) {
    const latest = game.player.bag.at(-1);
    if (latest) gearTab = equipment[latest.base].slot;
  }
  activeDialog = name;
  dialog.dataset.view = name;
  renderDialog();
  if (!dialog.open) dialog.showModal();
  else {
    dialog.scrollTop = 0;
    get('dialog-close').focus();
  }
}

dialog.addEventListener('close', () => { activeDialog = null; pressed.clear(); });
game.openShop = () => openDialog('shop');
get('dialog-close').addEventListener('click', () => dialog.close());
get('respawn').addEventListener('click', () => {
  game.respawn();
  refresh();
  canvas.focus({ preventScroll: true });
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.open === 'shop') {
    if (game.zoneData.shop) {
      const [x, y] = game.zoneData.shop;
      game.interact('shop', { x, y });
    }
  } else if (data.open) openDialog(data.open);
  if (data.mapView) showMap(data.mapView);
  if (data.zone) { game.requestTravel(data.zone); refresh(); }
  if (data.skill != null) game.cast(Number(data.skill));
  if (data.item) game.use(data.item);
  if (data.claim) { game.claim(data.claim); refresh(); }
  if (data.role) {
    if (game.pickClass(data.role)) dialog.close();
    else if (game.notice) {
      const info = dialogBody.querySelector('p');
      if (info) info.textContent = game.notice.message;
    }
    refresh();
  }
  if (Object.hasOwn(slots, data.gearTab)) {
    gearTab = data.gearTab;
    rerenderBag('[data-gear-tab="' + gearTab + '"]');
  }
  if (data.equip) {
    game.equip(data.equip);
    rerenderBag('[data-equip="' + data.equip + '"]');
    refresh();
  }
  if (data.sell) {
    game.sell(data.sell);
    rerenderBag('[data-gear-tab="' + gearTab + '"]');
  }
  if (data.buy) { game.buy(data.buy); renderDialog(); }
  if (data.online === 'host') connect();
  if (data.online === 'leave') stopOnline('已退出好友 PK。');
  if (data.online === 'copy') copyInvite();
});

function showMap(view) {
  mapView = view;
  get('local-map').hidden = view !== 'local';
  routes.hidden = view !== 'routes';
  get('map-legend').innerHTML = view === 'local'
    ? '<span><i></i> 自己</span><span><i></i> 出口</span><span><i></i> 敌人</span>'
    : '<span><i></i> 安全区</span><span><i></i> 刷怪区</span><span><i></i> 危险区</span>';
  for (const button of document.querySelectorAll('[data-map-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mapView === view));
  }
  if (view === 'local') renderSurvey(get('survey'), game);
}

function useBattlefield(event, run = false) {
  if (game.player.dead || dialog.open) return false;
  canvas.focus({ preventScroll: true });
  const point = battlefield.point(event), object = battlefield.targetAt(point);
  if (event.shiftKey && !run) {
    if (object?.enemy) game.select(object.enemy, false);
    else game.target = null;
    game.cast(0, { stay: true, point });
  } else if (object?.shop) {
    const [x, y] = object.shop;
    game.interact('shop', { x, y });
  } else if (object?.exit) game.approachExit(object.exit[0]);
  else if (object?.drop) game.collect(object.drop);
  else if (object?.enemy && !run) game.select(object.enemy);
  else { game.walk(point.x, point.y, { run }); return true; }
  return false;
}

canvas.addEventListener('click', event => {
  if (lastPointerType === 'touch' || lastPointerType === 'pen') useBattlefield(event);
});
canvas.addEventListener('pointerdown', event => {
  lastPointerType = event.pointerType;
  if (event.pointerType !== 'mouse' || ![0, 2].includes(event.button)) return;
  event.preventDefault();
  const run = event.button === 2;
  heldPointer = useBattlefield(event, run) ? {
    clientX: event.clientX, clientY: event.clientY, run, next: performance.now() + 220,
  } : null;
});
canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('pointermove', event => {
  const object = battlefield.targetAt(battlefield.point(event));
  canvas.classList.toggle('is-interactive', !!object);
  canvas.classList.toggle('is-target', !!object?.enemy);
  if (heldPointer) {
    heldPointer.clientX = event.clientX;
    heldPointer.clientY = event.clientY;
  }
});
canvas.addEventListener('pointerleave', () => { heldPointer = null; });
window.addEventListener('pointerup', () => { heldPointer = null; });
window.addEventListener('pointercancel', () => { heldPointer = null; });

const moveKeys = {
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};
window.addEventListener('keydown', event => {
  if (dialog.open || event.ctrlKey || event.altKey || event.metaKey) return;
  const { code } = event;
  if (event.target instanceof HTMLButtonElement && (code === 'Space' || code === 'Enter')) return;
  if (code === 'Tab' && (document.activeElement !== canvas || event.shiftKey)) return;
  if (event.target === document.body || event.target === canvas || !['Tab', 'Space'].includes(code)) {
    if (Object.hasOwn(moveKeys, code) || ['Space', 'Tab', 'F1', 'F2'].includes(code)) event.preventDefault();
    pressed.add(code);
    if (event.repeat) return;
    if (code === 'Tab') game.cycleTarget();
    if (code === 'Escape' && !game.player.dead) {
      game.target = null; game.bufferedCast = null; game.stopMoving();
      canvas.blur();
    }
    if (code === 'Space') game.cast(0, { stay: event.shiftKey });
    if (code === 'Digit1' || code === 'F1') game.cast(1, { stay: event.shiftKey });
    if (code === 'Digit2' || code === 'F2') game.cast(2, { stay: event.shiftKey });
    if (code === 'Digit3') game.use('potion');
    if (code === 'Digit4') game.use('mana');
    if (code === 'KeyR') game.use('scroll');
    if (code === 'KeyE') game.pickNearby();
    if (code === 'KeyB') openDialog('bag');
    if (code === 'KeyM') showMap(mapView === 'local' ? 'routes' : 'local');
  }
});
window.addEventListener('keyup', event => pressed.delete(event.code));
window.addEventListener('blur', () => { pressed.clear(); heldPointer = null; });

get('sound').addEventListener('click', async () => {
  soundOn = !soundOn;
  const button = get('sound');
  if (soundOn) {
    try { audio ??= new AudioContext(); await audio.resume(); }
    catch { soundOn = false; }
  }
  button.setAttribute('aria-pressed', soundOn);
  button.innerHTML = '<i aria-hidden="true"></i> 音效' + (soundOn ? '开' : '关');
  if (soundOn) playSound('item');
});
const tones = {
  swing: [190, 72, .13, .035], hit: [238, 82, .12, .090], 'heavy-hit': [155, 48, .22, .15], block: [690, 316, .14, .095],
  bolt: [575, 255, .15, .07], area: [340, 128, .21, .087], dash: [175, 75, .13, .065], shield: [466, 650, .18, .06],
  heal: [380, 580, .19, .068], poison: [277, 166, .17, .045], down: [137, 51, .23, .11], item: [375, 610, .12, .055],
  level: [400, 810, .24, .075], loot: [786, 1114, .27, .074], step: [97, 47, .10, .025], 'run-step': [124, 48, .105, .045],
};
const foley = { swing: [1120, .032], hit: [1810, .105], 'heavy-hit': [1750, .156], block: [3450, .085],
  step: [225, .043], 'run-step': [255, .061], down: [173, .078] };
let noise;
function playSound(kind) {
  if (!soundOn || audio?.state !== 'running') return;
  const start = audio.currentTime;
  const [high, low, length, peak] = tones[kind] ?? tones.item;
  const voice = audio.createOscillator(), gain = audio.createGain();
  voice.type = kind.includes('hit') || kind.includes('step') ? 'triangle' : 'sine';
  voice.frequency.setValueAtTime(high, start);
  voice.frequency.exponentialRampToValueAtTime(low, start + length * .71);
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + .012);
  gain.gain.exponentialRampToValueAtTime(.0001, start + length);
  voice.connect(gain).connect(audio.destination);
  voice.start(start);
  voice.stop(start + length + .01);
  if (!foley[kind]) return;
  if (!noise) {
    noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .24), audio.sampleRate);
    const sample = noise.getChannelData(0);
    for (let i = 0; i < sample.length; i++) sample[i] = Math.random() * 2 - 1;
  }
  const [frequency, volume] = foley[kind];
  const sample = audio.createBufferSource(), filter = audio.createBiquadFilter(), envelope = audio.createGain();
  sample.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = .84;
  envelope.gain.setValueAtTime(volume, start);
  envelope.gain.exponentialRampToValueAtTime(.0001, start + length * .84);
  sample.connect(filter).connect(envelope).connect(audio.destination);
  sample.start(start);
}
game.onSound = playSound;

function updateOnline(patch) {
  Object.assign(online, patch);
  if (activeDialog === 'online') renderOnline();
}

function renderOnline() {
  const phase = online.phase;
  if (phase === 'idle') {
    dialogBody.innerHTML = '<p>创建邀请，或输入好友的邀请口令。连接后两人会进入同一校场。</p>' +
      '<button class="primary" data-online="host">创建邀请</button>' +
      '<form class="online-form"><input name="code" aria-label="邀请口令" placeholder="输入邀请口令" maxlength="24" required>' +
      '<button class="secondary" type="submit">加入好友</button></form><p class="online-message" role="status"></p>';
    dialogBody.querySelector('input').value = online.join;
  } else if (phase === 'invite') {
    dialogBody.innerHTML = '<p>将邀请链接或口令发给好友。请保持此页面打开。</p>' +
      '<div class="online-form"><input aria-label="房间口令" id="room-code" readonly><button class="primary" data-online="copy">复制链接</button></div>' +
      '<button class="secondary" data-online="leave">关闭邀请</button><p class="online-message" role="status"></p>';
    get('room-code').value = online.code;
  } else {
    dialogBody.innerHTML = '<p class="online-message" role="status"></p><button class="secondary" data-online="leave">' +
      (phase === 'playing' ? '退出好友 PK' : '取消连接') + '</button>';
  }
  replaceText(dialogBody.querySelector('.online-message'), online.message);
}
dialogBody.addEventListener('submit', event => {
  if (activeDialog !== 'online') return;
  event.preventDefault();
  const code = new FormData(event.currentTarget.querySelector('form')).get('code').trim().toLowerCase();
  online.join = code;
  if (/^[a-f\d]{12}$/.test(code)) connect(code);
  else updateOnline({ message: '请输入 12 位邀请口令。' });
});

async function connect(code) {
  if (session || online.phase !== 'idle') return;
  if (game.locked) { updateOnline({ message: '请脱离战斗后再连接。' }); return; }
  const request = {};
  session = request;
  updateOnline({ phase: 'connecting', message: '正在连接好友服务…' });
  try {
    const { Duel } = await import('./duel.js');
    if (session !== request) return;
    const duel = new Duel(game, code, {
      invite: ownCode => updateOnline({ phase: 'invite', code: ownCode, message: '等待好友加入…' }),
      paired: () => {
        updateOnline({ phase: 'playing', message: '好友已连接。你们可以在校场交战。' });
        if (dialog.open && activeDialog === 'online') dialog.close();
        refresh();
        game.hint('好友已进入校场，点击对方开始 PK。');
      },
      ended: message => stopOnline(message),
    });
    session = duel;
  } catch { stopOnline('好友服务暂时无法连接，请稍后重试。'); }
}

function stopOnline(message) {
  const duel = session;
  session = null;
  duel?.close?.();
  updateOnline({ phase: 'idle', code: '', message });
  game.hint(message);
}

async function copyInvite() {
  const link = new URL(location.pathname, location.origin);
  link.searchParams.set('pk', online.code);
  try { await navigator.clipboard.writeText(link.href); }
  catch {
    get('room-code')?.select();
    replaceText(dialogBody.querySelector('.online-message'), '链接复制失败，可以复制口令发给好友。');
    return;
  }
  replaceText(dialogBody.querySelector('.online-message'), '邀请链接已复制。');
}

if (/^[a-f\d]{12}$/.test(inviteParam ?? '')) openDialog('online');
refresh();
let previous = performance.now();
function frame(timestamp) {
  const dt = Math.min(.055, (timestamp - previous) / 1000);
  previous = timestamp;
  let x = 0, y = 0;
  for (const code of pressed) {
    const vector = moveKeys[code];
    if (vector) { x += vector[0]; y += vector[1]; }
  }
  if (heldPointer && timestamp > heldPointer.next) {
    const point = battlefield.point(heldPointer);
    game.walk(point.x, point.y, { run: heldPointer.run });
    heldPointer.next = timestamp + 140;
  }
  const shift = pressed.has('ShiftLeft') || pressed.has('ShiftRight');
  const attack = pressed.has('Space');
  game.tick(dt, x || y ? { x, y, run: shift } : null, attack, shift && attack);
  session?.tick?.(dt);
  battlefield.render(timestamp / 1000);
  if (game.time - lastUi > .09) { refresh(); lastUi = game.time; }
  if (game.time - lastSave > 1.8) { save(); lastSave = game.time; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
