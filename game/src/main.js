// Emberkeep Tactics — main: the battle state machine, the game loop, autoplay.
// One battle is three maps; the wardens carry their wounds (and a small mend)
// from one map to the next. The loop draws every frame and lets enemy turns
// resolve on a short timer, or instantly under ?autoplay=.
import { VIEW_W, VIEW_H, MAPS, PLAYER_ORDER, PLAYER_STARTS, HEAL_BETWEEN_MAPS } from './config.js';
import { makeRng, seedFromUrl } from './random.js';
import { buildGrid } from './world.js';
import { makePlayerUnit, makeEnemyUnit, living, turnOrder, resetUnitIds } from './units.js';
import { enemyAct } from './ai.js';
import { autopilotStep, stageShot } from './shots.js';
import { bindInput } from './input.js';
import { render } from './render.js';
import { sfx, toggleMute } from './audio.js';

const params = new URLSearchParams(window.location.search);
const SEED = seedFromUrl(window.location.search);
const AUTOPLAY = params.get('autoplay') === '1';
const SHOT = params.get('shot') || '';

export class Battle {
  constructor(seed) {
    this.rng = makeRng(seed);
    this.seed = seed;
    this.mapIndex = 0;
    this.round = 1;
    this.screen = 'title';
    this.phase = 'player';
    this.grid = [];
    this.units = [];
    this.order = [];
    this.turnIndex = 0;
    this.selected = null;
    this.hover = null;
    this.hoverUnit = null;
    this.skillMode = false;
    this.log = [];
    this.floaters = [];
    this.buttons = [];
    this.enemyTimer = 0;
    this.result = null;
    // A board to draw behind the title screen, before any battle starts.
    this.grid = buildGrid(MAPS[0].layout);
  }

  mapName() {
    return MAPS[this.mapIndex].name;
  }

  phaseLabel() {
    if (this.screen !== 'play') return this.screen;
    return this.phase === 'player' ? 'Your turn' : 'Horde turn';
  }

  activeUnit() {
    const u = this.order[this.turnIndex];
    return u && u.alive ? u : null;
  }

  /** Start (or restart) a map, carrying the wardens' health between maps. */
  startBattle(mapIndex) {
    this.mapIndex = mapIndex;
    this.round = 1;
    this.screen = 'play';
    this.phase = 'player';
    this.selected = null;
    this.hover = null;
    this.hoverUnit = null;
    this.skillMode = false;
    this.log = [];
    this.floaters = [];
    this.enemyTimer = 0;
    this.result = null;
    resetUnitIds();
    const def = MAPS[mapIndex];
    this.grid = buildGrid(def.layout);
    const survivors = this.carriedHealth || null;
    this.units = [];
    PLAYER_ORDER.forEach((classId, i) => {
      const start = PLAYER_STARTS[i];
      const unit = makePlayerUnit(classId, start.x, start.y);
      if (survivors && survivors[classId] !== undefined) {
        unit.hp = Math.min(unit.maxHp, survivors[classId] + HEAL_BETWEEN_MAPS);
      }
      this.units.push(unit);
    });
    for (const e of def.enemies) this.units.push(makeEnemyUnit(e.kind, e.x, e.y));
    this.log.push(`${def.name} — ${def.par}`);
    this.log.push('Your wardens take the field. Click one to begin.');
    this.beginRound();
  }

  /** Begin a round: fresh order by speed, every unit ready to act. */
  beginRound() {
    for (const u of this.units) {
      if (u.alive) { u.acted = false; u.moved = false; }
    }
    this.order = turnOrder(this.units);
    this.turnIndex = 0;
    this.setActive();
  }

  setActive() {
    while (this.turnIndex < this.order.length) {
      const u = this.order[this.turnIndex];
      if (u.alive && !u.acted) break;
      this.turnIndex += 1;
    }
    if (this.turnIndex >= this.order.length) {
      this.round += 1;
      this.beginRound();
      return;
    }
    const active = this.activeUnit();
    this.phase = active.side;
    this.skillMode = false;
    this.selected = active.side === 'player' ? active : this.selected;
    if (active.side === 'enemy') this.enemyTimer = AUTOPLAY || SHOT ? 0 : 0.55;
    else sfx.turn();
  }

  /** Advance to the next unit that still has a turn to take. */
  advanceTurn() {
    this.turnIndex += 1;
    this.setActive();
  }

  /** The active unit has finished acting: check the battle, then move on. */
  afterAction() {
    const active = this.activeUnit();
    if (active) active.acted = true;
    this.checkEnd();
    if (this.screen === 'play') this.advanceTurn();
  }

  /** End the player's part of the round: every warden left stands down. */
  endPlayerTurn() {
    for (const u of this.order) {
      if (u.side === 'player' && u.alive) u.acted = true;
    }
    this.log.push('Turn ends — the horde stirs.');
    this.advanceTurn();
  }

  /** Move a unit to a tile with a short slide animation. */
  moveUnit(unit, x, y) {
    unit.anim = { fromX: unit.x, fromY: unit.y, toX: x, toY: y, t: 0 };
    unit.x = x;
    unit.y = y;
    unit.moved = true;
    this.log.push(`${unit.name} moves to (${x + 1}, ${y + 1}).`);
    sfx.move();
  }

  /** Run one enemy unit's turn right now (used by the loop timer and autoplay). */
  runEnemyTurn() {
    const active = this.activeUnit();
    if (!active || active.side !== 'enemy') return;
    enemyAct(this.rng, this.grid, this.units, active, this.log);
    this.checkEnd();
    if (this.screen === 'play') this.advanceTurn();
  }

  /**
   * One autopilot player turn: the active warden acts, then every enemy
   * between it and the next warden resolves at once. Used by ?autoplay=
   * and by the screenshot staging.
   */
  advancePlayerTurn() {
    if (this.screen !== 'play') return;
    let guard = 0;
    while (this.screen === 'play' && guard < 40) {
      const active = this.activeUnit();
      if (!active) break;
      if (active.side === 'player') {
        autopilotStep(this);
        this.checkEnd();
        if (this.screen !== 'play') break;
        this.advanceTurn();
      } else {
        this.runEnemyTurn();
      }
      guard += 1;
      const next = this.activeUnit();
      if (next && next.side === 'player' && next !== active) break;
    }
  }

  checkEnd() {
    if (this.screen !== 'play') return;
    if (living(this.units, 'enemy').length === 0) {
      this.carriedHealth = {};
      for (const u of living(this.units, 'player')) this.carriedHealth[u.classId] = u.hp;
      this.screen = 'victory';
      this.result = 'victory';
      this.log.push('Victory! The map is clear.');
      sfx.victory();
    } else if (living(this.units, 'player').length === 0) {
      this.screen = 'defeat';
      this.result = 'defeat';
      this.log.push('Defeat — the wardens have fallen.');
      sfx.defeat();
    }
  }

  nextMap() {
    if (this.mapIndex < MAPS.length - 1) this.startBattle(this.mapIndex + 1);
  }

  restart() {
    this.carriedHealth = null;
    this.startBattle(0);
  }

  /** Per-frame housekeeping: animations, floaters, the enemy timer. */
  tick(dt) {
    for (const u of this.units) {
      if (u.anim) {
        u.anim.t += dt * 4;
        if (u.anim.t >= 1) u.anim = null;
      }
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2);
    }
    for (const f of this.floaters) f.t += dt * 0.9;
    this.floaters = this.floaters.filter((f) => f.t < 1);
    if (this.screen === 'play') {
      const active = this.activeUnit();
      if (active && active.side === 'enemy') {
        this.enemyTimer -= dt;
        if (this.enemyTimer <= 0) this.runEnemyTurn();
      }
    }
  }
}

/** Boot the game on the page's canvas. */
export function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  const state = new Battle(SEED);

  const hooks = {
    onMove(unit, x, y) { state.moveUnit(unit, x, y); },
    onSkill() {
      const active = state.activeUnit();
      if (!active || active.side !== 'player' || !active.skill || active.skillUses <= 0 || active.acted) {
        state.log.push('No skill ready on the active warden.');
        return;
      }
      state.skillMode = !state.skillMode;
      if (state.skillMode) state.log.push(`${active.skill.name}: click a target in the purple tiles.`);
      sfx.select();
    },
    onEndTurn() { if (state.phase === 'player') state.endPlayerTurn(); },
    onRestart() { state.restart(); },
    onNextMap() { state.nextMap(); },
    onMute() {
      const muted = toggleMute();
      state.log.push(muted ? 'Sound off.' : 'Sound on.');
    },
    onCycle() {
      const wardens = state.units.filter((u) => u.side === 'player' && u.alive);
      if (wardens.length === 0) return;
      const idx = wardens.indexOf(state.selected);
      state.selected = wardens[(idx + 1) % wardens.length];
      sfx.select();
    },
    afterAction() { state.afterAction(); },
  };
  bindInput(canvas, state, hooks);

  if (SHOT) {
    state.screen = 'play';
    stageShot(SHOT, state);
  } else if (AUTOPLAY) {
    state.startBattle(0);
    state.autoplay = true;
  }

  let last = performance.now();
  let autoplayGuard = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (AUTOPLAY && state.screen === 'play' && autoplayGuard < 400) {
      autoplayGuard += 1;
      state.advancePlayerTurn();
      if (state.screen === 'victory' && state.mapIndex < 2) state.nextMap();
    }
    state.tick(dt);
    render(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Test hooks: the play-test harness reads the battle through these.
  window.__emberkeep = {
    state,
    seed: () => state.seed,
    result: () => state.result,
    screen: () => state.screen,
    map: () => state.mapIndex,
    round: () => state.round,
    log: () => state.log.slice(),
  };
  return state;
}

boot();
