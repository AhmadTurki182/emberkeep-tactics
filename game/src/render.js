// Emberkeep Tactics — render: everything the player sees on one canvas.
// Board on the left, turn order and unit cards on the right; range overlays
// are translucent tints that never hide the tiles beneath them.
import { TILE, COLS, ROWS, BOARD_W, BOARD_H, PANEL_W, VIEW_W, VIEW_H, TERRAIN } from './config.js';
import { terrainAt, reachableTiles, attackTiles } from './world.js';
import { damagePreview, living } from './units.js';

const BOARD_Y = 64;
const HEADER_H = 64;
const PANEL_X = BOARD_W;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrainTile(ctx, grid, x, y) {
  const kind = terrainAt(grid, x, y);
  const def = TERRAIN[kind];
  const px = x * TILE;
  const py = BOARD_Y + y * TILE;
  ctx.fillStyle = (x + y) % 2 === 0 ? def.base : def.alt;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  if (kind === 'forest') {
    ctx.fillStyle = '#1d4023';
    for (const [ox, oy, s] of [[14, 18, 13], [34, 12, 15], [30, 36, 12]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - s);
      ctx.lineTo(px + ox - s * 0.7, py + oy + s * 0.6);
      ctx.lineTo(px + ox + s * 0.7, py + oy + s * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'hill') {
    ctx.fillStyle = 'rgba(255,235,180,0.35)';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 48);
    ctx.lineTo(px + 32, py + 16);
    ctx.lineTo(px + 54, py + 48);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'water') {
    ctx.strokeStyle = 'rgba(190,230,255,0.55)';
    ctx.lineWidth = 2;
    for (const wy of [20, 34, 48]) {
      ctx.beginPath();
      ctx.moveTo(px + 10, py + wy);
      ctx.quadraticCurveTo(px + 22, py + wy - 5, px + 32, py + wy);
      ctx.quadraticCurveTo(px + 44, py + wy + 5, px + 54, py + wy);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (kind === 'ember') {
    ctx.fillStyle = '#ffb347';
    for (const [ox, oy, r] of [[18, 20, 4], [40, 34, 5], [28, 46, 3], [48, 16, 3]]) {
      ctx.beginPath();
      ctx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawUnit(ctx, state, unit) {
  let x = unit.x;
  let y = unit.y;
  if (unit.anim) {
    const t = Math.min(1, unit.anim.t);
    x = unit.anim.fromX + (unit.anim.toX - unit.anim.fromX) * t;
    y = unit.anim.fromY + (unit.anim.toY - unit.anim.fromY) * t;
  }
  const px = x * TILE + TILE / 2;
  const py = BOARD_Y + y * TILE + TILE / 2;
  const isActive = state.activeUnit() === unit;
  const isSelected = state.selected === unit;
  const r = 20;
  if (isActive) {
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, r + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Token: coloured disc, darker rim, class glyph.
  ctx.fillStyle = unit.dark;
  ctx.beginPath();
  ctx.arc(px, py + 2, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = unit.side === 'player' ? '#1c2416' : '#fff';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, px, py + 1);
  if (unit.stunned) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('STUNNED', px, py - r - 10);
  }
  // HP bar under the token, inside the tile, with the numbers beside it.
  const bw = 40;
  const bx = px - bw / 2;
  const by = py + r + 4;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(bx, by, bw, 5);
  ctx.fillStyle = unit.hp / unit.maxHp > 0.5 ? '#7fd08a' : unit.hp / unit.maxHp > 0.25 ? '#e8b23a' : '#d84a5a';
  ctx.fillRect(bx, by, bw * (unit.hp / unit.maxHp), 5);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, px, by + 13);
  if (isSelected) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,60,40,${unit.flash * 0.45})`;
    ctx.beginPath();
    ctx.arc(px, py, r + 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOverlays(ctx, state) {
  const active = state.activeUnit();
  if (!active || state.phase !== 'player' || active.acted) return;
  if (!active.moved) {
    ctx.fillStyle = 'rgba(90,160,255,0.38)';
    for (const t of reachableTiles(state.grid, state.units, active)) {
      ctx.fillRect(t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Attack tiles: a red ring on an enemy in reach, a faint tint elsewhere.
  ctx.fillStyle = 'rgba(255,80,60,0.22)';
  ctx.strokeStyle = 'rgba(255,80,60,0.75)';
  ctx.lineWidth = 2;
  for (const t of attackTiles(state.grid, active.x, active.y, active.range)) {
      const foe = state.units.find((u) => u.alive && u.x === t.x && u.y === t.y && u.side === 'enemy');
      if (foe) {
        ctx.beginPath();
        ctx.arc(t.x * TILE + TILE / 2, BOARD_Y + t.y * TILE + TILE / 2, TILE / 2 - 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
      }
  }
  if (state.skillMode && active.skill) {
    ctx.fillStyle = 'rgba(180,140,232,0.25)';
    const reach = active.range + 1;
    for (let ty = 0; ty < ROWS; ty += 1) {
      for (let tx = 0; tx < COLS; tx += 1) {
        if (Math.abs(tx - active.x) + Math.abs(ty - active.y) <= reach) {
          ctx.fillRect(tx * TILE + 2, BOARD_Y + ty * TILE + 2, TILE - 4, TILE - 4);
        }
      }
    }
  }
  if (state.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(state.hover.x * TILE + 2, BOARD_Y + state.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
}

function drawHeader(ctx, state) {
  ctx.fillStyle = '#20261c';
  ctx.fillRect(0, 0, VIEW_W, HEADER_H);
  ctx.fillStyle = '#e8b23a';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBERKEEP TACTICS', 16, HEADER_H / 2 - 8);
  ctx.fillStyle = '#c9d4b8';
  ctx.font = '15px sans-serif';
  ctx.fillText(state.mapName(), 16, HEADER_H / 2 + 16);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`Round ${state.round}  •  ${state.phaseLabel()}`, VIEW_W - 16, HEADER_H / 2 - 8);
  ctx.fillStyle = '#c9d4b8';
  ctx.font = '14px sans-serif';
  const foes = living(state.units, 'enemy').length;
  const friends = living(state.units, 'player').length;
  ctx.fillText(`Wardens ${friends}  •  Horde ${foes}`, VIEW_W - 16, HEADER_H / 2 + 16);
  ctx.textAlign = 'left';
}

function drawHints(ctx, state) {
  ctx.fillStyle = '#20261c';
  ctx.fillRect(0, BOARD_Y + BOARD_H, BOARD_W, VIEW_H - BOARD_Y - BOARD_H);
  ctx.fillStyle = '#9fb08a';
  ctx.font = '14px sans-serif';
  ctx.textBaseline = 'middle';
  const hint = state.screen === 'play'
    ? 'Click a warden • blue = move • red ring = attack • Q = skill • Space = end turn • Tab = next warden • M = mute'
    : 'Press Enter to play again';
  ctx.fillText(hint, 16, BOARD_Y + BOARD_H + 40);
}

function drawPanel(ctx, state) {
  const x0 = PANEL_X + 16;
  const w = PANEL_W - 32;
  ctx.fillStyle = '#262b20';
  ctx.fillRect(PANEL_X, 0, PANEL_W, VIEW_H);

  // Turn order.
  ctx.fillStyle = '#e8b23a';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('TURN ORDER', x0, 30);
  const order = state.order.filter((u) => u.alive);
  let cx = x0;
  const cy = 44;
  for (const u of order) {
    const isActive = state.activeUnit() === u;
    ctx.fillStyle = isActive ? '#ffe9a8' : u.color;
    rr(ctx, cx, cy, 34, 34, 6);
    ctx.fill();
    ctx.fillStyle = u.side === 'player' ? '#1c2416' : '#fff';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(u.glyph, cx + 17, cy + 23);
    ctx.textAlign = 'left';
    if (isActive) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 2;
      rr(ctx, cx - 2, cy - 2, 38, 38, 7);
      ctx.stroke();
    }
    if (u.acted) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      rr(ctx, cx, cy, 34, 34, 6);
      ctx.fill();
    }
    cx += 40;
  }

  // Selected / hovered unit card.
  const shown = state.hoverUnit || state.selected || state.activeUnit();
  let y = 100;
  ctx.fillStyle = '#e8b23a';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('UNIT', x0, y);
  y += 8;
  if (shown) {
    ctx.fillStyle = '#333a2c';
    rr(ctx, x0, y, w, 108, 8);
    ctx.fill();
    ctx.fillStyle = shown.color;
    ctx.beginPath();
    ctx.arc(x0 + 30, y + 30, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shown.side === 'player' ? '#1c2416' : '#fff';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(shown.glyph, x0 + 30, y + 37);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`${shown.name} — ${shown.title}`, x0 + 60, y + 26);
    ctx.fillStyle = '#c9d4b8';
    ctx.font = '14px sans-serif';
    ctx.fillText(`HP ${shown.hp}/${shown.maxHp}   Move ${shown.move}   Range ${shown.range}   Hit ${shown.hit}%`, x0 + 60, y + 50);
    const tileName = TERRAIN[terrainAt(state.grid, shown.x, shown.y)].name;
    ctx.fillText(`Stands on ${tileName}  •  Tile (${shown.x + 1}, ${shown.y + 1})`, x0 + 60, y + 72);
    if (shown.skill) {
      const skillLine = `Skill: ${shown.skill.name} (${shown.skillUses} left) — ${shown.skill.desc}`;
      ctx.fillText(skillLine.slice(0, 66), x0 + 12, y + 96);
    } else {
      ctx.fillText('No skill — it fights with tooth and claw.', x0 + 12, y + 96);
    }
    y += 120;
  } else {
    ctx.fillStyle = '#9fb08a';
    ctx.font = '14px sans-serif';
    ctx.fillText('Hover a unit to inspect it.', x0, y + 20);
    y += 40;
  }

  // Damage preview.
  ctx.fillStyle = '#e8b23a';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('DAMAGE PREVIEW', x0, y);
  y += 8;
  const active = state.activeUnit();
  const target = state.hoverUnit && state.hoverUnit.side === 'enemy' ? state.hoverUnit : null;
  ctx.fillStyle = '#333a2c';
  rr(ctx, x0, y, w, 64, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '14px sans-serif';
  if (active && target && !active.acted) {
    const tiles = attackTiles(state.grid, active.x, active.y, active.range);
    if (tiles.some((t) => t.x === target.x && t.y === target.y)) {
      const p = damagePreview(state.grid, active, target);
      ctx.fillText(`${active.name} → ${target.name}: ${p.min}–${p.max} damage`, x0 + 12, y + 22);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(`Hit ${p.chance}%  •  expected ${p.expected.toFixed(1)} damage`, x0 + 12, y + 46);
    } else {
      ctx.fillText(`${target.name} is out of ${active.name}'s range.`, x0 + 12, y + 22);
      ctx.fillStyle = '#9fb08a';
      ctx.fillText('Move closer — blue tiles show where you can step.', x0 + 12, y + 46);
    }
  } else if (active && active.acted) {
    ctx.fillText(`${active.name} has already acted this round.`, x0 + 12, y + 22);
    ctx.fillStyle = '#9fb08a';
    ctx.fillText('Press Space to end the turn.', x0 + 12, y + 46);
  } else {
    ctx.fillText('Hover an enemy while a warden is active', x0 + 12, y + 22);
    ctx.fillStyle = '#9fb08a';
    ctx.fillText('to preview the damage before you strike.', x0 + 12, y + 46);
  }
  y += 76;

  // Battle log.
  ctx.fillStyle = '#e8b23a';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('BATTLE LOG', x0, y);
  y += 10;
  ctx.fillStyle = '#1d211a';
  const logH = 150;
  rr(ctx, x0, y, w, logH, 8);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y, w, logH);
  ctx.clip();
  ctx.fillStyle = '#d7e0c8';
  ctx.font = '13px sans-serif';
  const lines = state.log.slice(-9);
  lines.forEach((line, i) => {
    ctx.fillText(line.slice(0, 64), x0 + 10, y + 20 + i * 15);
  });
  ctx.restore();
  y += logH + 18;

  // Buttons (hit rects recorded in panel-local coordinates for input.js).
  state.buttons = [];
  const btnW = (w - 12) / 2;
  const btnH = 40;
  const activeSkill = active && active.skill && active.skillUses > 0 && !active.acted;
  drawButton(ctx, state, x0, y, btnW, btnH, 'skill',
    activeSkill ? `Skill: ${active.skill.name} (Q)` : 'Skill — used up', !!activeSkill);
  drawButton(ctx, state, x0 + btnW + 12, y, btnW, btnH, 'endturn', 'End Turn (Space)', state.phase === 'player');
  y += btnH + 10;
  drawButton(ctx, state, x0, y, btnW, btnH, 'mute', 'Sound: on/off (M)', true);
  if (state.screen === 'victory' && state.mapIndex < 2) {
    drawButton(ctx, state, x0 + btnW + 12, y, btnW, btnH, 'nextmap', 'Next Map →', true);
  } else {
    drawButton(ctx, state, x0 + btnW + 12, y, btnW, btnH, 'restart', 'Play Again', true);
  }
}

function drawButton(ctx, state, x, y, w, h, id, label, enabled) {
  ctx.fillStyle = enabled ? '#e8b23a' : '#4a4a42';
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = enabled ? '#1c2416' : '#c9c9c0';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label.slice(0, 30), x + w / 2, y + h / 2 + 5);
  ctx.textAlign = 'left';
  state.buttons.push({ id, x: x - PANEL_X, y, w, h });
}

function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of state.floaters || []) {
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    ctx.fillStyle = f.color;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(f.text, f.x * TILE + TILE / 2, BOARD_Y + f.y * TILE + 18 - f.t * 24);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawOverlayScreen(ctx, state, title, lines, accent) {
  ctx.fillStyle = 'rgba(10,14,8,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = accent;
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW_W / 2, 300);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 350 + i * 32));
  ctx.fillStyle = '#c9d4b8';
  ctx.font = '16px sans-serif';
  ctx.fillText('Press Enter to play again', VIEW_W / 2, 350 + lines.length * 32 + 24);
  ctx.textAlign = 'left';
}

/** Draw the whole game for the current state. */
export function render(ctx, state) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#141810';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHeader(ctx, state);
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) drawTerrainTile(ctx, state.grid, x, y);
  }
  drawOverlays(ctx, state);
  for (const unit of state.units) {
    if (unit.alive) drawUnit(ctx, state, unit);
  }
  drawFloaters(ctx, state);
  drawHints(ctx, state);
  drawPanel(ctx, state);
  if (state.screen === 'title') {
    drawOverlayScreen(ctx, state, 'EMBERKEEP TACTICS', [
      'A turn-based tactics battle for the Emberkeep Wardens.',
      'Move your four wardens, strike the Ashen Horde, and hold the gate.',
      'Click a warden, then a blue tile to move, a red-ringed enemy to attack.',
    ], '#e8b23a');
  } else if (state.screen === 'victory') {
    const last = state.mapIndex >= 2;
    drawOverlayScreen(ctx, state, last ? 'THE KEEP IS YOURS!' : 'VICTORY!', [
      last ? 'All three maps are clear. The Emberkeep stands.' : `${state.mapName()} is clear — the horde is broken.`,
      `Rounds fought: ${state.round}  •  Wardens standing: ${living(state.units, 'player').length}`,
      last ? 'You finished the campaign.' : 'Click Next Map in the panel to march on.',
    ], '#7fd08a');
  } else if (state.screen === 'defeat') {
    drawOverlayScreen(ctx, state, 'THE KEEP FALLS', [
      'Your wardens have fallen. The horde takes the gate.',
      'Press Enter to try the battle again.',
    ], '#d84a5a');
  }
}
