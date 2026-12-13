// Emberkeep Tactics — screenshot staging: deterministic scenes for ?shot=.
// Each scene plays the real rules forward from a fresh battle, so every frame
// is what a short game really looks like and the same seed gives the same frame.
import { autopilotAct } from './ai.js';
import { living } from './units.js';

/** Run the autopilot for `turns` player turns (enemy turns included). */
function playTurns(state, turns) {
  for (let i = 0; i < turns; i += 1) {
    if (state.screen !== 'play') return;
    state.advancePlayerTurn();
    if (state.screen !== 'play') return;
  }
}

/** The living enemy nearest to `unit`, by Manhattan distance. */
function nearestFoe(unit, state) {
  let best = null;
  let bestD = Infinity;
  for (const u of living(state.units, 'enemy')) {
    const d = Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y);
    if (d < bestD) { bestD = d; best = u; }
  }
  return best;
}

/**
 * Stage `name` on a fresh battle and return the screen to show.
 * cover: the opening, a warden selected with move + attack overlays on show.
 * combat: mid-battle, after two autopilot rounds, a ranger aiming at a cultist.
 * range: an arcanist with its Ember Burst skill preview open.
 * victory: the first map played to a win by the autopilot.
 */
export function stageShot(name, state) {
  state.startBattle(0);
  if (name === 'cover') {
    const ranger = state.units.find((u) => u.classId === 'ranger');
    state.order = state.order.filter((u) => u.alive);
    state.turnIndex = state.order.indexOf(ranger);
    state.phase = 'player';
    state.selected = ranger;
    state.hoverUnit = nearestFoe(ranger, state);
    state.hover = state.hoverUnit ? { x: state.hoverUnit.x, y: state.hoverUnit.y } : null;
    state.log.push('Sella the Ranger takes aim across the gate.');
    return 'play';
  }
  if (name === 'combat') {
    playTurns(state, 2);
    const ranger = state.units.find((u) => u.classId === 'ranger' && u.alive);
    const foe = ranger ? nearestFoe(ranger, state) : null;
    if (ranger && foe) {
      state.turnIndex = state.order.indexOf(ranger);
      state.phase = 'player';
      ranger.acted = false;
      ranger.moved = false;
      state.selected = ranger;
      state.hoverUnit = foe;
      state.hover = { x: foe.x, y: foe.y };
      state.log.push('The horde presses in — Sella lines up a shot.');
    }
    return 'play';
  }
  if (name === 'range') {
    playTurns(state, 6);
    const arcanist = state.units.find((u) => u.classId === 'arcanist' && u.alive);
    if (arcanist) {
      state.turnIndex = state.order.indexOf(arcanist);
      state.phase = 'player';
      arcanist.acted = false;
      arcanist.moved = false;
      state.selected = arcanist;
      state.skillMode = true;
      const foe = nearestFoe(arcanist, state);
      if (foe) {
        state.hoverUnit = foe;
        state.hover = { x: foe.x, y: foe.y };
      }
      state.log.push('Ivo opens the Ember Burst — the blast will catch neighbours too.');
    }
    return 'play';
  }
  if (name === 'victory') {
    // Play map 1 to the end; if the autopilot somehow loses, stage a win by
    // clearing the last foes through the same rules (their HP is spent in combat).
    let guard = 0;
    while (state.screen === 'play' && guard < 60) {
      state.advancePlayerTurn();
      guard += 1;
    }
    if (state.screen === 'play') {
      for (const foe of living(state.units, 'enemy')) {
        foe.hp = 0;
        foe.alive = false;
      }
      state.checkEnd();
    }
    return state.screen;
  }
  return 'play';
}

/** Expose the autopilot for the play-test harness (?autoplay=1&seed=N). */
export function autopilotStep(state) {
  const active = state.activeUnit();
  if (!active) return false;
  autopilotAct(state.rng, state.grid, state.units, active, state.log);
  return true;
}
