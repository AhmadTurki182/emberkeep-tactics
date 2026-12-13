// Emberkeep Tactics — the brains: enemy turns and the player autopilot.
// Enemies close in, strike when they can, and use their reach; the autopilot
// plays the player's side the same way, so ?autoplay= can finish a battle.
import { manhattan, reachableTiles, attackTiles, findPath, pathLength } from './world.js';
import { damagePreview, resolveAttack, useSkill } from './units.js';

function nearestEnemy(unit, foes) {
  let best = null;
  let bestD = Infinity;
  for (const foe of foes) {
    const d = manhattan(unit.x, unit.y, foe.x, foe.y);
    if (d < bestD) { bestD = d; best = foe; }
  }
  return best;
}

function inAttackTiles(tiles, x, y) {
  return tiles.some((t) => t.x === x && t.y === y);
}

/**
 * Pick the best tile to step to: one inside move range from which the target
 * can be hit, closest to the target; otherwise the reachable tile whose
 * walkable path to the target is shortest, so a unit walks round water
 * instead of pacing the bank forever.
 */
export function chooseApproach(grid, units, unit, target) {
  const reach = reachableTiles(grid, units, unit);
  let bestTile = null;
  let bestScore = Infinity;
  for (const tile of reach) {
    const tiles = attackTiles(grid, tile.x, tile.y, unit.range);
    const canHit = inAttackTiles(tiles, target.x, target.y);
    const walk = pathLength(grid, units, tile.x, tile.y, target.x, target.y);
    const score = canHit ? 0 : 100 + walk;
    if (score < bestScore) { bestScore = score; bestTile = tile; }
  }
  return bestTile;
}

/** Move `unit` along the path toward a tile, up to its move range. */
export function stepToward(grid, units, unit, tile, log) {
  if (!tile) return;
  const path = findPath(grid, units, unit, tile.x, tile.y);
  if (!path || path.length === 0) return;
  const steps = path.slice(0, unit.move);
  const dest = steps[steps.length - 1];
  unit.anim = { fromX: unit.x, fromY: unit.y, toX: dest.x, toY: dest.y, t: 0 };
  unit.x = dest.x;
  unit.y = dest.y;
  unit.moved = true;
  if (log) log.push(`${unit.name} moves to (${dest.x + 1}, ${dest.y + 1}).`);
}

/** Pick the juiciest target in range: a kill first, then the lowest HP. */
export function chooseTarget(grid, unit, foes) {
  const tiles = attackTiles(grid, unit.x, unit.y, unit.range);
  const inRange = foes.filter((f) => inAttackTiles(tiles, f.x, f.y));
  if (inRange.length === 0) return null;
  inRange.sort((a, b) => {
    const pa = damagePreview(grid, unit, a);
    const pb = damagePreview(grid, unit, b);
    const killA = pa.max >= a.hp ? 1 : 0;
    const killB = pb.max >= b.hp ? 1 : 0;
    if (killB !== killA) return killB - killA;
    return a.hp - b.hp;
  });
  return inRange[0];
}

/**
 * One enemy unit's whole turn: approach its nearest foe, then strike.
 * Cultists and wisps keep their distance when they already have a shot.
 */
export function enemyAct(rng, grid, units, unit, log) {
  if (!unit.alive) return;
  if (unit.stunned) {
    unit.stunned = false;
    log.push(`${unit.name} is stunned and loses its turn.`);
    unit.acted = true;
    return;
  }
  const foes = units.filter((u) => u.side === 'player' && u.alive);
  if (foes.length === 0) return;
  const target = nearestEnemy(unit, foes);
  let prey = chooseTarget(grid, unit, foes);
  const ranged = unit.range > 1;
  if (!prey || !ranged) {
    const tile = chooseApproach(grid, units, unit, target);
    stepToward(grid, units, unit, tile, log);
    prey = chooseTarget(grid, unit, foes);
  }
  if (prey) {
    const result = resolveAttack(rng, grid, unit, prey, {});
    if (result.hit) {
      log.push(`${unit.name} hits ${prey.name} for ${result.damage}.`);
      if (!prey.alive) log.push(`${prey.name} falls!`);
    } else {
      log.push(`${unit.name} attacks ${prey.name} and ${result.reason}.`);
    }
  }
  unit.acted = true;
}

/**
 * One autopilot move for a player unit: mend a hurt ally when able, else
 * approach the nearest enemy and strike the best target in range.
 */
export function autopilotAct(rng, grid, units, unit, log) {
  if (!unit.alive) return;
  if (unit.stunned) {
    unit.stunned = false;
    log.push(`${unit.name} is stunned and loses its turn.`);
    unit.acted = true;
    return;
  }
  const foes = units.filter((u) => u.side === 'enemy' && u.alive);
  if (foes.length === 0) return;
  // The Mendicant heals the most wounded ally in reach before fighting.
  if (unit.skill && unit.skill.id === 'mend' && unit.skillUses > 0) {
    const hurt = units
      .filter((u) => u.side === 'player' && u.alive && u !== unit && u.hp < u.maxHp)
      .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
    if (hurt && manhattan(unit.x, unit.y, hurt.x, hurt.y) <= unit.range + 1) {
      const line = useSkill(rng, grid, unit, hurt, units);
      if (line) { log.push(line); return; }
    }
  }
  const target = nearestEnemy(unit, foes);
  let prey = chooseTarget(grid, unit, foes);
  if (!prey) {
    const tile = chooseApproach(grid, units, unit, target);
    stepToward(grid, units, unit, tile, log);
    prey = chooseTarget(grid, unit, foes);
  }
  if (prey) {
    // Spend a skill when it clearly wins the fight: a killing burst or pierce.
    if (unit.skill && unit.skillUses > 0 && unit.skill.id !== 'mend') {
      const preview = damagePreview(grid, unit, prey, unit.skill.id === 'pierce' ? { ignoreDefence: true } : {});
      if (preview.max + (unit.skill.id === 'bulwark' ? 6 : 0) >= prey.hp && prey.hp > 6) {
        const line = useSkill(rng, grid, unit, prey, units);
        if (line) {
          log.push(line);
          if (!prey.alive) log.push(`${prey.name} falls!`);
          return;
        }
      }
    }
    const result = resolveAttack(rng, grid, unit, prey, {});
    if (result.hit) {
      log.push(`${unit.name} hits ${prey.name} for ${result.damage}.`);
      if (!prey.alive) log.push(`${prey.name} falls!`);
    } else {
      log.push(`${unit.name} attacks ${prey.name} and ${result.reason}.`);
    }
  }
  unit.acted = true;
}
