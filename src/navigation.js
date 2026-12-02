import { HEIGHT, WIDTH, zones, distance, keepInArea } from './world.js';

const GRID = 32;
const WALK_MARGIN = 6;
const gridWidth = Math.floor(WIDTH / GRID) + 1;
const gridHeight = Math.floor(HEIGHT / GRID) + 1;
const surveys = new WeakMap();

export function standable(zone, point) {
  const clamped = keepInArea(point.x, point.y, zone.bounds);
  if (distance(point, clamped) > .5) return false;
  return !zone.props.some(([, x, y, , rx, ry]) => rx &&
    ((point.x - x) / (rx + WALK_MARGIN)) ** 2 + ((point.y - y) / (ry + WALK_MARGIN)) ** 2 < 1);
}

export function lineOfTravel(zone, from, to) {
  const delta = distance(from, to);
  const steps = Math.max(1, Math.ceil(delta / 12));
  for (let step = 1; step <= steps; step++) {
    const f = step / steps;
    if (!standable(zone, { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f })) return false;
  }
  return true;
}

function survey(zone) {
  if (!surveys.has(zone)) {
    const nodes = Array.from({ length: gridWidth * gridHeight }, (_, id) => {
      const point = { x: (id % gridWidth) * GRID, y: Math.floor(id / gridWidth) * GRID, id };
      return standable(zone, point) ? point : null;
    });
    surveys.set(zone, nodes);
  }
  return surveys.get(zone);
}

function nearestNode(nodes, point, test = () => true) {
  let best = null, nearest = Infinity;
  for (const node of nodes) {
    if (!node) continue;
    const delta = distance(node, point);
    if (delta >= nearest || !test(node)) continue;
    nearest = delta;
    best = node;
  }
  return best;
}

export function planWalk(zone, from, point) {
  const nodes = survey(zone);
  const bounded = keepInArea(point.x, point.y, zone.bounds);
  const finish = standable(zone, bounded) ? bounded : nearestNode(nodes, bounded);
  if (!finish) return [];
  if (lineOfTravel(zone, from, finish)) return [finish];

  const start = nearestNode(nodes, from, node => lineOfTravel(zone, from, node));
  const end = nearestNode(nodes, finish, node => lineOfTravel(zone, node, finish));
  if (!start || !end) return [];
  const best = new Map([[start, { cost: 0, parent: null }]]);
  const open = new Set([start]);
  const steps = [-1, 0, 1];
  while (open.size) {
    let current, score = Infinity;
    for (const node of open) {
      const cost = best.get(node).cost + distance(node, end);
      if (cost < score) { score = cost; current = node; }
    }
    if (current === end) {
      const path = [finish];
      for (let node = end; node; node = best.get(node).parent) path.unshift(node);
      const smoothed = [];
      let anchor = from;
      for (let i = 0; i < path.length;) {
        let next = i;
        for (let j = path.length - 1; j > i; j--) {
          if (lineOfTravel(zone, anchor, path[j])) { next = j; break; }
        }
        anchor = path[next];
        smoothed.push(anchor);
        i = next + 1;
      }
      return smoothed;
    }
    open.delete(current);
    for (const dy of steps) {
      for (const dx of steps) {
        if (!dx && !dy) continue;
        const col = current.id % gridWidth + dx;
        if (col < 0 || col >= gridWidth) continue;
        const node = nodes[current.id + dy * gridWidth + dx];
        if (!node) continue;
        const cost = best.get(current).cost + distance(current, node);
        if (cost >= (best.get(node)?.cost ?? Infinity) || !lineOfTravel(zone, current, node)) continue;
        best.set(node, { cost, parent: current });
        open.add(node);
      }
    }
  }
  return [];
}

export function stepOnMap(zone, point, dx, dy) {
  const proposed = { x: point.x + dx, y: point.y + dy };
  if (lineOfTravel(zone, point, proposed)) return proposed;
  const horizontal = { x: proposed.x, y: point.y }, vertical = { x: point.x, y: proposed.y };
  const options = Math.abs(dx) > Math.abs(dy) ? [horizontal, vertical] : [vertical, horizontal];
  return options.find(option => lineOfTravel(zone, point, option)) ?? point;
}

export function zoneRoute(from, to) {
  if (!Object.hasOwn(zones, from) || !Object.hasOwn(zones, to)) return [];
  const seen = new Set([from]);
  const queue = [[from, []]];
  for (const [zone, steps] of queue) {
    if (zone === to) return steps;
    for (const [next] of zones[zone].exits) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([next, [...steps, next]]);
    }
  }
  return [];
}
