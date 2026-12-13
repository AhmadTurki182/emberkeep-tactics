// Emberkeep Tactics — input: mouse clicks, hover and keyboard for one battle.
// Click a warden to select it, click a blue tile to move, click a red-ringed
// enemy to attack, press a skill key or click the skill button, Space ends the turn.
import { TILE, BOARD_W, BOARD_H } from './config.js';
import { inBounds, reachableTiles, attackTiles } from './world.js';
import { damagePreview, resolveAttack, useSkill } from './units.js';
import { sfx } from './audio.js';

/**
 * Wire the canvas and keys to the game state. `hooks` carries the callbacks
 * the main loop owns: onSelect, onMove, onAttack, onSkill, onEndTurn, onRestart.
 */
export function bindInput(canvas, state, hooks) {
  function tileFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    return { x: Math.floor(px / TILE), y: Math.floor(py / TILE), px, py };
  }

  function unitAt(x, y) {
    return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
  }

  canvas.addEventListener('mousemove', (event) => {
    const t = tileFromEvent(event);
    state.hover = inBounds(t.x, t.y) ? { x: t.x, y: t.y } : null;
    state.hoverUnit = state.hover ? unitAt(state.hover.x, state.hover.y) : null;
  });

  canvas.addEventListener('mouseleave', () => {
    state.hover = null;
    state.hoverUnit = null;
  });

  canvas.addEventListener('click', (event) => {
    if (state.screen !== 'play') return;
    if (state.phase !== 'player') return;
    const t = tileFromEvent(event);
    if (t.px > BOARD_W) {
      handlePanelClick(t.px - BOARD_W, t.py, hooks, state);
      return;
    }
    if (!inBounds(t.x, t.y)) return;
    handleBoardClick(t.x, t.y, state, hooks, unitAt);
  });

  window.addEventListener('keydown', (event) => {
    if (state.screen !== 'play') {
      if (event.key === 'Enter' && state.screen !== 'play') hooks.onRestart();
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (state.phase === 'player') hooks.onEndTurn();
    } else if (event.key === 'Escape') {
      state.selected = null;
      state.skillMode = false;
    } else if (event.key.toLowerCase() === 'q') {
      hooks.onSkill();
    } else if (event.key.toLowerCase() === 'm') {
      hooks.onMute();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      hooks.onCycle();
    }
  });
}

/** Panel clicks: skill button, end-turn button, mute, and next-map button. */
function handlePanelClick(px, py, hooks, state) {
  for (const btn of state.buttons || []) {
    if (px >= btn.x && px < btn.x + btn.w && py >= btn.y && py < btn.y + btn.h) {
      if (btn.id === 'skill') hooks.onSkill();
      else if (btn.id === 'endturn') hooks.onEndTurn();
      else if (btn.id === 'mute') hooks.onMute();
      else if (btn.id === 'nextmap') hooks.onNextMap();
      else if (btn.id === 'restart') hooks.onRestart();
      return;
    }
  }
}

function handleBoardClick(x, y, state, hooks, unitAt) {
  const active = state.activeUnit();
  const clicked = unitAt(x, y);

  // Skill targeting: a click on a valid target casts the skill.
  if (state.skillMode && active && active.skill) {
    const line = useSkill(state.rng, state.grid, active, clicked, state.units);
    if (line) {
      state.log.push(line);
      sfx.skill();
      state.skillMode = false;
      hooks.afterAction();
    } else {
      state.log.push('That skill cannot reach there.');
    }
    return;
  }

  // Click an enemy inside the active unit's attack tiles: attack it.
  if (active && clicked && clicked.side === 'enemy' && !active.acted) {
    const tiles = attackTiles(state.grid, active.x, active.y, active.range);
    if (tiles.some((t) => t.x === x && t.y === y)) {
      const preview = damagePreview(state.grid, active, clicked);
      const result = resolveAttack(state.rng, state.grid, active, clicked, {});
      if (result.hit) {
        state.log.push(`${active.name} hits ${clicked.name} for ${result.damage} (hit ${preview.chance}%).`);
        if (!clicked.alive) state.log.push(`${clicked.name} falls!`);
        state.floaters.push({ x: clicked.x, y: clicked.y, text: `-${result.damage}`, color: '#ffd24a', t: 0 });
        sfx.hit();
      } else {
        state.log.push(`${active.name} attacks ${clicked.name} and ${result.reason}.`);
        state.floaters.push({ x: clicked.x, y: clicked.y, text: 'MISS', color: '#ffffff', t: 0 });
        sfx.miss();
      }
      hooks.afterAction();
      return;
    }
  }

  // Click a blue reachable tile: move the active unit there.
  if (active && !active.moved && !active.acted) {
    const reach = reachableTiles(state.grid, state.units, active);
    if (reach.some((t) => t.x === x && t.y === y)) {
      hooks.onMove(active, x, y);
      return;
    }
  }

  // Click one of your wardens: select it (only when it is their turn).
  if (clicked && clicked.side === 'player') {
    if (clicked === active) {
      state.selected = clicked;
      sfx.select();
    } else if (!clicked.acted) {
      state.log.push(`${clicked.name} is not the active unit — it is ${active ? active.name : 'nobody'}'s turn.`);
      state.selected = active;
    } else {
      state.selected = clicked;
    }
    return;
  }

  state.selected = active;
}
