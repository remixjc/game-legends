import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const output = new URL('../src/art/', import.meta.url).pathname;
const input = new URL('../assets/', import.meta.url).pathname;
await mkdir(output, { recursive: true });

const maps = {
  plaza: ['hongming_village_pk_plaza', 25, 1200],
  village: ['hongming_village_buildings', 58, 1140],
  field: ['wilderness_novice_field', 0, 963],
  tomb: ['skeleton_tomb', 35, 1180],
  den: ['red_demon_boss_room', 35, 1180],
  prison: ['hongming_prison_underground', 25, 1200],
};

for (const [name, [file, top, height]] of Object.entries(maps)) {
  // The field PNG ends partway through the bottom rows. Use the intact area.
  await sharp(input + 'maps/' + file + '.png', { failOn: 'none' })
    .extract({ left: 0, top, width: 1881, height })
    .resize(1440, 882, { fit: 'fill' }).webp({ quality: 87 }).toFile(output + name + '.webp');
}

const forms = {
  warrior: ['characters/warrior_three_view', '48,245 55,198 51,181 66,183 59,153 60,108 82,89 106,69 120,72 118,41 132,51 139,25 158,19 171,32 174,52 190,39 182,82 195,88 204,64 221,84 247,97 247,116 265,121 253,136 269,143 251,160 260,171 250,181 268,198 258,250 244,267 228,269 224,251 221,278 230,307 221,321 231,358 218,384 221,425 235,459 239,470 225,481 199,479 189,450 174,398 166,373 155,391 144,361 139,391 136,356 128,372 116,434 120,450 113,473 67,477 69,463 91,441 92,421 82,365 80,335 91,313 82,317 90,268 98,242 79,264 67,273 52,262'],
  mage: ['characters/mage_three_view', '35,88 31,67 39,72 39,46 51,53 55,66 64,55 70,71 63,91 58,106 64,119 64,149 70,171 90,168 111,152 127,145 142,118 148,102 124,93 127,84 157,71 170,49 191,38 209,44 219,65 204,56 201,67 239,85 232,94 208,102 222,115 244,108 239,118 258,150 269,181 258,180 268,226 283,234 283,253 272,276 276,290 268,283 264,310 254,343 246,338 266,396 259,392 272,436 286,450 313,464 280,468 237,466 221,481 202,474 202,461 171,467 122,469 116,457 97,461 115,440 125,400 139,344 130,290 117,293 104,306 101,280 87,253 82,202 72,190 81,236 88,284 103,347 115,390 106,395 95,352 82,300 66,215 57,173 56,133 46,107 49,94'],
  taoist: ['characters/taoist_three_view', '16,427 36,384 63,353 67,321 93,277 94,258 102,241 106,219 122,169 124,147 145,123 158,117 169,103 169,81 177,60 180,42 199,38 204,46 197,56 206,69 236,54 229,51 249,45 248,38 253,42 254,51 271,66 280,78 275,86 270,140 274,189 283,205 271,201 269,173 262,160 262,183 274,230 283,258 281,287 268,309 277,324 281,342 293,367 280,362 270,345 268,385 267,413 249,416 246,433 252,459 245,468 222,464 212,443 210,423 171,425 168,442 170,459 149,463 121,460 120,455 138,438 146,412 130,416 126,401 116,410 116,372 105,383 103,377 116,341 112,324 123,288 116,271 103,280 82,305 72,332 71,352 61,368 37,391'],
  straw: ['monsters/minor_monster_codex', '19,197 17,187 41,180 55,164 65,174 91,167 83,144 96,121 114,119 131,134 130,166 150,178 174,170 188,180 200,180 199,189 176,192 181,219 163,208 156,223 147,196 129,199 128,222 141,262 142,294 154,323 133,304 128,320 122,305 119,365 106,368 100,316 94,323 90,296 80,323 75,304 62,332 76,287 74,272 90,226 81,197 71,197 61,216 54,207 42,230 39,204'],
  cat: ['monsters/minor_monster_codex', '147,365 153,355 157,339 156,326 158,317 153,292 176,298 182,279 163,278 160,260 166,247 176,236 184,237 182,245 174,260 174,269 186,269 195,261 216,250 234,262 246,276 251,304 258,322 262,343 270,355 260,361 248,358 244,337 236,327 230,344 213,361 207,375 189,375 181,365 174,368 147,372'],
  boar: ['monsters/minor_monster_codex', '259,230 276,241 284,220 308,207 322,194 341,192 368,200 390,210 413,233 430,247 437,278 435,299 442,322 447,359 432,362 415,347 405,332 392,346 381,366 361,366 354,352 353,373 333,372 327,355 322,338 316,329 302,352 300,366 282,367 283,352 295,337 275,332 253,315 247,293 266,304 262,281 266,260'],
  skeleton: ['monsters/minor_monster_codex', '401,329 411,304 430,276 438,271 442,249 449,225 456,209 462,181 470,170 471,144 480,128 497,125 506,138 509,154 518,169 527,162 543,177 547,187 540,201 553,216 551,261 555,266 549,286 536,291 532,278 540,257 540,228 526,218 511,230 518,248 526,266 520,290 530,315 532,341 544,368 546,379 532,383 522,370 517,350 507,327 493,298 486,318 484,341 487,368 456,374 450,367 469,351 466,317 466,290 475,260 478,235 468,211 461,227 452,248 454,260 447,274 443,289 432,298'],
  boss: ['monsters/boss_red_demon_boar', '58,178 72,199 96,209 119,166 101,134 129,145 145,116 152,132 164,99 168,113 180,78 188,111 209,66 211,96 240,77 266,38 252,88 277,73 318,49 299,89 329,90 360,74 342,100 371,100 399,109 369,117 410,130 413,150 437,172 461,192 483,212 509,225 521,251 539,275 545,310 566,317 557,326 540,321 533,310 536,344 545,366 559,401 560,433 537,438 504,435 503,411 478,380 450,368 436,366 417,386 422,397 404,412 385,424 352,422 354,407 363,387 373,377 361,357 317,421 320,436 305,453 243,455 237,440 246,416 232,413 231,391 206,395 196,415 182,433 143,432 140,426 155,399 158,360 173,325 177,302 158,313 135,310 117,294 114,279 137,280 128,261 117,249 93,244 72,228 62,211'],
};

for (const [name, [file, polygon]] of Object.entries(forms)) {
  const points = polygon.split(' ').map(point => point.split(',').map(Number));
  const left = Math.min(...points.map(([x]) => x)) - 2;
  const top = Math.min(...points.map(([, y]) => y)) - 2;
  const width = Math.max(...points.map(([x]) => x)) - left + 3;
  const height = Math.max(...points.map(([, y]) => y)) - top + 3;
  const mask = Buffer.from(`<svg width="${width}" height="${height}"><polygon points="${points.map(([x, y]) => `${x-left},${y-top}`).join(' ')}" fill="white"/></svg>`);
  const source = await sharp(input + file + '.png').resize(750, 500).toBuffer();
  const clipped = await sharp(source).extract({ left, top, width, height }).ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  await sharp(clipped).resize({ height: name === 'boss' ? 200 : 156, withoutEnlargement: true })
    .webp({ quality: 89 }).toFile(output + name + '.webp');
  if (['warrior', 'mage', 'taoist'].includes(name)) {
    const portrait = { warrior: [112, 21], mage: [128, 41], taoist: [155, 46] }[name];
    await sharp(source).extract({ left: portrait[0], top: portrait[1], width: 82, height: 89 })
      .resize(96, 96, { fit: 'fill' }).webp({ quality: 89 }).toFile(output + name + '-head.webp');
  }
}

const icons = {
  potion: ['ui/item_icons_16', 168, 101, 59], mana: ['ui/item_icons_16', 403, 102, 61],
  scroll: ['ui/item_icons_16', 285, 190, 60], gold: ['ui/item_icons_16', 403, 282, 60],
  shard: ['ui/item_icons_16', 520, 281, 61],
  slash: ['effects/warrior_skills_vfx', 327, 354, 96],
  fire: ['effects/warrior_skills_vfx', 77, 353, 96],
  dash: ['effects/warrior_skills_vfx', 580, 353, 96],
  bolt: ['effects/mage_skills_vfx', 163, 191, 45],
  ice: ['effects/mage_skills_vfx', 162, 428, 47],
  shield: ['effects/mage_skills_vfx', 528, 428, 45],
  poison: ['effects/taoist_skills_vfx', 320, 334, 108],
  summon: ['effects/taoist_skills_vfx', 73, 334, 108],
  heal: ['effects/taoist_skills_vfx', 570, 334, 108],
};

for (const [name, [file, left, top, width]] of Object.entries(icons)) {
  const source = await sharp(input + file + '.png').resize(750, 500).toBuffer();
  await sharp(source).extract({ left, top, width, height: width }).resize(88, 88)
    .webp({ quality: 90 }).toFile(output + name + '.webp');
}

const equipmentIcons = {
  iron: ['warrior', 255, 183, 96],
  bone: ['mage', 485, 226, 97],
  ring: ['warrior', 626, 240, 98],
  charm: ['warrior', 579, 154, 94],
  relic: ['taoist', 594, 301, 98],
};
for (const [name, [role, left, top, width]] of Object.entries(equipmentIcons)) {
  const source = await sharp(input + 'armor/' + role + '_armor_set.png').resize(750, 500).toBuffer();
  await sharp(source).extract({ left, top, width, height: width }).resize(88, 88)
    .modulate({ brightness: 1.15 }).webp({ quality: 91 }).toFile(output + name + '.webp');
}

const dropIcons = {
  'rust-edge': ['weapons/warrior_weapons', 137, 191, 115],
  'bone-edge': ['weapons/taoist_weapons', 214, 214, 80],
  'ember-blade': ['weapons/warrior_weapons', 434, 186, 121],
  'hide-coat': ['armor/taoist_armor_set', 311, 154, 143],
  'bone-mail': ['armor/mage_armor_set', 225, 92, 155],
  'ember-plate': ['armor/warrior_armor_set', 277, 84, 163],
  'amber-band': ['armor/warrior_armor_set', 513, 230, 100],
  'spirit-beads': ['armor/mage_armor_set', 552, 166, 118],
};
for (const [name, [file, left, top, width]] of Object.entries(dropIcons)) {
  const source = await sharp(input + file + '.png').resize(750, 500).toBuffer();
  await sharp(source).extract({ left, top, width, height: width }).resize(88, 88)
    .modulate({ brightness: 1.2 }).webp({ quality: 91 }).toFile(output + name + '.webp');
}
