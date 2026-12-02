import sharp from 'sharp';
const directory = new URL('../src/art/', import.meta.url).pathname;
const sources = new Map();
for (const zone of ['village', 'plaza', 'field', 'tomb', 'den', 'prison']) {
  sources.set(zone, await sharp(directory + zone + '.webp').resize(750, 460).png().toBuffer());
}

const ground = {
  sand: ['village', 180, 295, 62, 54],
  slate: ['plaza', 303, 277, 114, 102],
  heath: ['field', 184, 309, 139, 87],
  loam: ['field', 409, 270, 107, 74],
  ruin: ['tomb', 264, 291, 156, 91],
  volcanic: ['den', 278, 179, 104, 72],
  dungeon: ['prison', 301, 174, 78, 107],
};

for (const [name, [zone, left, top, width, height]] of Object.entries(ground)) {
  const w = 196, h = 138;
  const photo = await sharp(sources.get(zone)).extract({ left, top, width, height })
    .resize(w, h, { fit: 'fill' }).modulate({ saturation: name === 'volcanic' ? .83 : .75 }).png().toBuffer();
  let patch = photo;
  if (name === 'sand') {
    const sample = await sharp(photo).removeAlpha().raw().toBuffer();
    const tones = await sharp(photo).removeAlpha().blur(5.5).raw().toBuffer();
    const palette = [151, 111, 76];
    const pixels = sample.map((value, i) => Math.max(0, Math.min(255, palette[i % 3] + (value - tones[i]) * 1.9)));
    patch = await sharp(pixels, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  }
  const pieces = [
    { input: patch, left: 0, top: 0 },
    { input: await sharp(patch).flop().png().toBuffer(), left: w, top: 0 },
    { input: await sharp(patch).flip().png().toBuffer(), left: 0, top: h },
    { input: await sharp(patch).flip().flop().png().toBuffer(), left: w, top: h },
  ];
  await sharp({ create: { width: w * 2, height: h * 2, channels: 3, background: '#292117' } })
    .composite(pieces).webp({ quality: 88 }).toFile(directory + 'ground-' + name + '.webp');
}

const props = {
  arch: ['plaza', 'M255 62 L271 58 277 49 277 35 280 27 287 25 298 30 301 42 324 40 350 43 356 37 356 31 362 29 368 34 372 45 371 56 378 62 389 60 403 62 411 61 412 65 407 73 399 74 398 92 390 97 391 143 403 152 399 159 387 161 379 157 382 149 381 105 375 96 369 91 366 96 366 125 367 150 375 161 367 167 347 170 340 164 347 149 347 108 343 92 332 86 318 84 307 85 298 90 298 119 299 151 306 162 298 168 282 170 272 165 279 155 280 129 279 101 274 83 266 83 255 88 251 82 254 74 Z'],
  forge: ['village', 'M17 129 L39 103 51 78 73 79 94 68 171 64 201 59 214 49 231 67 237 85 267 104 270 123 261 132 262 169 276 183 284 204 274 220 290 243 277 262 251 276 217 274 190 293 165 301 140 299 113 286 91 286 60 270 41 268 26 252 15 230 9 190 19 181 35 188 28 165 22 144 Z'],
  shop: ['village', 'M276 83 L286 61 310 49 311 36 321 33 323 46 395 41 441 39 447 32 452 34 454 50 470 79 488 94 491 106 482 112 481 157 492 181 483 190 461 201 432 197 408 206 380 204 352 217 324 203 299 202 280 183 283 165 283 128 292 120 289 100 Z'],
  hut: ['village', 'M497 119 L531 91 557 82 562 71 585 70 601 79 633 90 655 103 671 94 687 100 708 106 729 139 731 151 723 166 715 188 714 221 739 231 745 250 736 264 712 282 684 288 664 278 637 284 606 292 571 280 549 278 526 271 508 257 486 248 479 239 495 228 500 202 513 181 514 149 495 137 Z'],
  firepit: ['village', 'M309 341 Q312 328 327 319 L343 313 349 285 355 307 362 314 367 303 377 319 393 326 Q421 336 416 353 Q416 367 396 370 Q356 389 316 370 Q299 358 309 341 Z'],
  signpost: ['plaza', 'M516 233 L523 235 525 252 542 252 567 258 583 246 598 247 595 267 589 270 583 299 581 313 567 311 575 293 533 284 526 301 520 300 521 279 514 276 515 251 Z'],
  barricade: ['plaza', 'M516 355 L523 362 535 353 550 342 558 344 573 354 586 339 595 317 603 318 616 341 630 335 649 326 662 328 677 323 692 331 698 350 712 359 729 380 733 404 722 416 690 409 671 416 646 412 630 421 602 418 585 428 551 421 530 410 518 391 Z'],
  cage: ['village', 'M552 343 L565 344 575 324 580 314 582 332 591 317 597 307 602 313 603 326 617 309 627 303 632 313 647 301 656 288 658 294 660 306 673 300 680 291 690 296 705 305 719 303 734 315 746 338 747 408 682 449 651 458 604 448 566 425 554 403 553 377 Z'],
  rubble: ['field', 'M30 256 L45 231 56 228 63 216 80 214 89 222 109 223 118 232 128 229 141 240 160 242 162 256 149 266 134 267 119 276 103 273 91 268 71 271 50 269 42 265 Z'],
  boulder: ['field', 'M61 172 L65 155 81 147 86 135 103 128 117 118 128 114 138 124 144 139 156 147 168 146 177 156 194 154 225 165 231 180 215 190 192 186 174 194 151 184 119 190 94 188 75 185 Z'],
  bush: ['field', 'M78 314 L87 303 86 292 92 287 97 277 108 274 112 267 121 267 122 277 135 276 140 285 151 292 152 307 143 318 123 327 100 329 94 324 Z'],
  stump: ['field', 'M23 166 L34 183 30 152 15 135 0 129 0 124 19 129 28 137 24 123 6 106 0 91 12 98 27 110 35 121 44 134 54 112 68 97 78 82 86 75 91 78 81 86 76 98 64 113 62 134 71 125 95 112 96 116 83 127 70 143 56 168 52 195 63 213 67 220 55 226 43 220 34 210 28 188 Z'],
  coffin: ['tomb', 'M123 223 L146 216 167 208 220 188 279 172 297 181 312 195 309 219 304 235 329 233 371 246 367 258 354 270 340 275 322 295 297 301 277 313 251 311 236 322 202 321 168 302 143 283 125 259 Z'],
  tombDoor: ['tomb', 'M498 170 L514 143 520 102 535 71 530 57 555 40 566 40 589 22 607 10 635 22 643 38 666 48 682 61 690 80 681 123 673 137 666 178 651 209 649 238 627 260 612 272 567 268 533 249 489 230 478 210 Z'],
  brokenPillar: ['tomb', 'M291 91 L295 78 309 71 321 66 337 73 345 90 347 125 358 129 360 153 375 159 389 179 381 198 362 208 339 208 308 191 287 174 285 154 299 142 295 115 Z'],
  dryBones: ['plaza', 'M194 265 L202 260 210 260 222 263 231 275 243 279 252 288 260 290 269 288 272 295 260 298 246 293 235 291 224 285 206 290 195 286 179 288 176 284 189 278 191 270 Z'],
  bones: ['tomb', 'M406 420 L435 412 441 403 462 402 473 390 486 385 500 373 515 375 537 390 548 393 568 381 586 396 593 416 574 427 559 423 533 412 514 426 489 429 485 440 466 451 428 450 411 444 421 433 Z'],
  spine: ['den', 'M502 229 L519 212 534 206 536 180 544 160 548 144 560 139 574 151 572 165 566 179 565 200 580 191 584 184 591 199 597 194 606 201 600 215 611 230 629 246 632 270 612 283 581 280 553 266 513 256 491 241 Z'],
  brazier: ['den', 'M268 42 L272 28 278 21 282 34 289 25 294 34 291 48 296 52 294 69 284 72 284 89 288 114 303 125 298 131 278 135 258 125 255 118 267 104 271 83 269 67 264 62 Z'],
  spires: ['den', 'M282 326 L303 329 298 299 306 273 310 308 326 320 336 292 327 278 340 279 350 298 359 287 356 268 350 254 371 265 380 300 398 288 400 273 407 279 407 304 422 317 437 303 440 309 431 332 408 347 424 346 419 372 397 390 372 398 343 386 315 384 294 368 282 358 Z'],
  ironGate: ['prison', 'M419 16 L452 14 489 39 528 20 561 36 570 55 608 75 633 101 628 143 611 167 592 211 565 241 546 288 508 283 468 259 433 225 416 177 405 134 Z'],
  torch: ['prison', 'M129 197 L132 179 137 166 138 153 145 155 150 148 151 162 160 187 157 200 151 205 150 230 141 248 133 252 138 229 136 209 Z'],
};
for (const [id, [zone, path]] of Object.entries(props)) {
  const points = path.match(/\d+/g).map(Number);
  const xs = points.filter((_, i) => i % 2 === 0), ys = points.filter((_, i) => i % 2 === 1);
  const left = Math.max(0, Math.min(...xs) - 3), top = Math.max(0, Math.min(...ys) - 3);
  const width = Math.min(750 - left, Math.max(...xs) - left + 3), height = Math.min(460 - top, Math.max(...ys) - top + 3);
  const mask = Buffer.from(`<svg width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}"><path d="${path}" fill="white"/></svg>`);
  const source = await sharp(sources.get(zone)).extract({ left, top, width, height })
    .ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  let image = sharp(source);
  if (id === 'arch') {
    const pixels = await image.raw().toBuffer();
    for (let i = 0; i < pixels.length; i += 4) {
      const luminance = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
      pixels[i + 3] *= 1 - Math.max(0, Math.min(1, (luminance - 135) / 27));
    }
    image = sharp(pixels, { raw: { width, height, channels: 4 } }).modulate({ brightness: .90, saturation: .83 });
  }
  await image.webp({ quality: 92 }).toFile(directory + 'prop-' + id + '.webp');
}
