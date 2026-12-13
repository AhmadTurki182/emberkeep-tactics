// Emberkeep Tactics — units: creation, damage rolls, hit chance, skills.
// A unit is one fighter on the grid; its class decides its numbers and its skill.
import { ENEMY_CLASSES, PLAYER_CLASSES, SKILL_USES_PER_MAP } from './config.js';
import { manhattan, terrainDef } from './world.js';

let nextId = 1;

/** Make a player unit of `classId` at a tile. */
export function makePlayerUnit(classId, x, y) {
  const cls = PLAYER_CLASSES[classId];
  return {
    id: nextId, side: 'player', classId, kind: classId,
    name: cls.hero, title: cls.name, glyph: cls.glyph, color: cls.color, dark: cls.dark,
    x, y, hp: cls.hp, maxHp: cls.hp, move: cls.move, range: cls.range,
    minDmg: cls.minDmg, maxDmg: cls.maxDmg, hit: cls.hit, speed: cls.speed,
    defence: cls.defence, skill: cls.skill, skillUses: SKILL_USES_PER_MAP,
    alive: true, acted: false, moved: false, stunned: false,
    anim: null, flash: 0,
  };
}

/** Make an enemy unit of `kind` at a tile. */
export function makeEnemyUnit(kind, x, y) {
  const cls = ENEMY_CLASSES[kind];
  return {
    id: nextId, side: 'enemy', classId: kind, kind,
    name: cls.name, title: cls.name, glyph: cls.glyph, color: cls.color, dark: cls.dark,
    x, y, hp: cls.hp, maxHp: cls.hp, move: cls.move, range: cls.range,
    minDmg: cls.minDmg, maxDmg: cls.maxDmg, hit: cls.hit, speed: cls.speed,
    defence: cls.defence, skill: null, skillUses: 0,
    alive: true, acted: false, moved: false, stunned: false,
    anim: null, flash: 0,
  };
}

/** Reset the id counter (fresh battle). */
export function resetUnitIds() {
  nextId = 1;
}

/**
 * Hit chance for `attacker` striking `defender` on this grid.
 * Forest shelters the defender (-15), a hill steadies the attacker (+10),
 * an ember pit under the defender burns bright and costs it cover (-5).
 */
export function hitChance(grid, attacker, defender, options = {}) {
  let chance = attacker.hit;
  const defTile = terrainDef(grid, defender.x, defender.y);
  const atkTile = terrainDef(grid, attacker.x, attacker.y);
  if (!options.ignoreDefence) chance -= defTile.defence;
  chance += atkTile.hitBonus;
  if (terrainAtIsEmber(grid, defender.x, defender.y)) chance += 5;
  return Math.max(5, Math.min(98, chance));
}

function terrainAtIsEmber(grid, x, y) {
  return grid[y] && grid[y][x] === 'ember';
}

/** Roll damage for a hit: class range minus the defender's armour, at least 1. */
export function rollDamage(rng, attacker, defender, options = {}) {
  let dmg = rng.int(attacker.minDmg, attacker.maxDmg);
  if (!options.ignoreDefence) dmg = Math.max(1, dmg - (defender.defence || 0));
  return dmg;
}

/** Damage preview shown before an attack: hit %, min/max damage, expected value. */
export function damagePreview(grid, attacker, defender, options = {}) {
  const chance = hitChance(grid, attacker, defender, options);
  const min = Math.max(1, attacker.minDmg - (options.ignoreDefence ? 0 : defender.defence || 0));
  const max = Math.max(1, attacker.maxDmg - (options.ignoreDefence ? 0 : defender.defence || 0));
  return { chance, min, max, expected: ((min + max) / 2) * (chance / 100) };
}

/**
 * Resolve one attack. Returns { hit, damage, reason } — the reason names why a
 * shot missed, so the log can tell the player plainly.
 */
export function resolveAttack(rng, grid, attacker, defender, options = {}) {
  const chance = hitChance(grid, attacker, defender, options);
  const roll = rng.next() * 100;
  if (roll >= chance) {
    const cover = terrainDef(grid, defender.x, defender.y).name;
    const reason = terrainDef(grid, defender.x, defender.y).defence > 0
      ? `missed — ${defender.name} sheltered in ${cover} (hit ${chance}%, rolled ${Math.floor(roll)})`
      : `missed — the shot went wide (hit ${chance}%, rolled ${Math.floor(roll)})`;
    return { hit: false, damage: 0, chance, roll: Math.floor(roll), reason };
  }
  let damage = rollDamage(rng, attacker, defender, options);
  if (options.bonusDamage) damage += options.bonusDamage;
  defender.hp = Math.max(0, defender.hp - damage);
  if (defender.hp === 0) defender.alive = false;
  defender.flash = 1;
  return { hit: true, damage, chance, roll: Math.floor(roll), reason: '' };
}

/** Apply a skill. Returns a log line describing what happened, or null when illegal. */
export function useSkill(rng, grid, user, target, units) {
  if (!user.skill || user.skillUses <= 0) return null;
  const skill = user.skill;
  if (skill.id === 'mend') {
    if (!target || target.side !== 'player' || !target.alive) return null;
    if (manhattan(user.x, user.y, target.x, target.y) > user.range + 1) return null;
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    user.skillUses -= 1;
    user.acted = true;
    return `${user.name} mends ${target.name} for ${healed} HP.`;
  }
  if (!target || target.side !== 'enemy' || !target.alive) return null;
  if (manhattan(user.x, user.y, target.x, target.y) > user.range + (terrainDef(grid, user.x, user.y).rangeBonus || 0)) return null;
  user.skillUses -= 1;
  user.acted = true;
  if (skill.id === 'bulwark') {
    const result = resolveAttack(rng, grid, user, target, { bonusDamage: 6 });
    if (result.hit) {
      target.stunned = true;
      return `${user.name}'s Bulwark Bash hits ${target.name} for ${result.damage} — ${target.name} is stunned and loses its next move.`;
    }
    return `${user.name}'s Bulwark Bash ${result.reason}.`;
  }
  if (skill.id === 'pierce') {
    const result = resolveAttack(rng, grid, user, target, { ignoreDefence: true });
    if (result.hit) return `${user.name}'s Piercing Shot pierces ${target.name} for ${result.damage} (armour ignored).`;
    return `${user.name}'s Piercing Shot ${result.reason}.`;
  }
  if (skill.id === 'burst') {
    const result = resolveAttack(rng, grid, user, target, {});
    let line = result.hit
      ? `${user.name}'s Ember Burst hits ${target.name} for ${result.damage}.`
      : `${user.name}'s Ember Burst ${result.reason}.`;
    const splash = units.filter((u) => u.side === 'enemy' && u.alive && u !== target
      && manhattan(u.x, u.y, target.x, target.y) === 1);
    for (const other of splash) {
      other.hp = Math.max(0, other.hp - 6);
      if (other.hp === 0) other.alive = false;
      other.flash = 1;
      line += ` ${other.name} burns for 6.`;
    }
    return line;
  }
  return null;
}

/** Units still standing on a side. */
export function living(units, side) {
  return units.filter((u) => u.side === side && u.alive);
}

/** Turn order for a round: fastest first, players before enemies on a tie. */
export function turnOrder(units) {
  return units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => (b.speed - a.speed) || (a.side === 'player' ? -1 : 1));
}
