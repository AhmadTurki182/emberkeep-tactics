// Emberkeep Tactics — the map: terrain grid, movement reach, attack range, sight.
// A tile is plain, forest, hill, water or ember pit; water blocks movement and sight.
import { COLS, ROWS, TERRAIN } from './config.js';

const GLYPH_TO_TERRAIN = { '.': 'plain', F: 'forest', H: 'hill', '~': 'water', E: 'ember' };

/** Build a terrain grid from a map layout's string rows. */
export function buildGrid(layout) {
  const grid = [];
  for (let y = 0; y < ROWS; y += 1) {
    const row = [];
    for (let x = 0; x < COLS; x += 1) {
      const ch = (layout[y] || '')[x] || '.';
      row.push(GLYPH_TO_TERRAIN[ch] || 'plain');
    }
    grid.push(row);
  }
  return grid;
}

export function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

export function terrainAt(grid, x, y) {
  if (!inBounds(x, y)) return 'water';
  return grid[y][x];
}

export function terrainDef(grid, x, y) {
  return TERRAIN[terrainAt(grid, x, y)];
}

/** Manhattan distance between two tiles. */
export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * Breadth-first reachable tiles for `unit` from its tile, within its move range.
 * Water blocks, units block, and the unit's own tile is excluded from the result.
 */
export function reachableTiles(grid, units, unit) {
  const seen = new Map();
  const key = (x, y) => `${x},${y}`;
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  seen.set(key(unit.x, unit.y), 0);
  const occupied = new Set(units.filter((u) => u.alive && u !== unit).map((u) => key(u.x, u.y)));
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.cost >= unit.move) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      if (terrainDef(grid, nx, ny).blocksMove) continue;
      if (occupied.has(key(nx, ny))) continue;
      if (seen.has(key(nx, ny))) continue;
      seen.set(key(nx, ny), cur.cost + 1);
      queue.push({ x: nx, y: ny, cost: cur.cost + 1 });
    }
  }
  seen.delete(key(unit.x, unit.y));
  return [...seen.entries()].map(([k, cost]) => {
    const [x, y] = k.split(',').map(Number);
    return { x, y, cost };
  });
}

/**
 * Tiles a unit standing at (x, y) can attack: Manhattan distance within its range,
 * plus the hill bonus when the attacker stands on a hill. Water between attacker
 * and target blocks a ranged shot; adjacent strikes ignore sight.
 */
export function attackTiles(grid, x, y, range) {
  const tiles = [];
  const bonus = terrainDef(grid, x, y).rangeBonus;
  const reach = range + bonus;
  for (let ty = 0; ty < ROWS; ty += 1) {
    for (let tx = 0; tx < COLS; tx += 1) {
      const d = manhattan(x, y, tx, ty);
      if (d === 0 || d > reach) continue;
      if (d > 1 && !hasSight(grid, x, y, tx, ty)) continue;
      tiles.push({ x: tx, y: ty, dist: d });
    }
  }
  return tiles;
}

/** Straight-line sight on the grid: no water tile between the two ends. */
export function hasSight(grid, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let i = 1; i < steps; i += 1) {
    const x = Math.round(ax + ((bx - ax) * i) / steps);
    const y = Math.round(ay + ((by - ay) * i) / steps);
    if (terrainDef(grid, x, y).blocksSight) return false;
  }
  return true;
}

/** The shortest walkable path (list of tiles) from a unit to a target tile, or null. */
export function findPath(grid, units, unit, tx, ty) {
  const key = (x, y) => `${x},${y}`;
  const occupied = new Set(units.filter((u) => u.alive && u !== unit).map((u) => key(u.x, u.y)));
  const prev = new Map();
  const queue = [{ x: unit.x, y: unit.y }];
  prev.set(key(unit.x, unit.y), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === tx && cur.y === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny) || prev.has(key(nx, ny))) continue;
      if (terrainDef(grid, nx, ny).blocksMove) continue;
      if (occupied.has(key(nx, ny)) && !(nx === tx && ny === ty)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === unit.x && cur.y === unit.y)) {
    path.unshift(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path;
}

/**
 * Walkable steps from tile (fromX, fromY) to the target tile, or Infinity.
 * The target's own tile counts as enterable, so this measures how far a
 * unit must walk to stand beside (or on) its foe — the true distance when
 * water forces a long way round, where Manhattan distance lies.
 */
export function pathLength(grid, units, fromX, fromY, tx, ty) {
  const key = (x, y) => `${x},${y}`;
  const occupied = new Set(units.filter((u) => u.alive && !(u.x === fromX && u.y === fromY)).map((u) => key(u.x, u.y)));
  const dist = new Map([[key(fromX, fromY), 0]]);
  const queue = [{ x: fromX, y: fromY }];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(key(cur.x, cur.y));
    if (cur.x === tx && cur.y === ty) return d;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny) || dist.has(key(nx, ny))) continue;
      if (terrainDef(grid, nx, ny).blocksMove) continue;
      if (occupied.has(key(nx, ny)) && !(nx === tx && ny === ty)) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return Infinity;
}
