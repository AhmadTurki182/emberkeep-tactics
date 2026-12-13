// Emberkeep Tactics — deterministic seeded random numbers (mulberry32).
// Every roll in the game comes from here, so a seed replays the same battle.
export function makeRng(seed) {
  let a = seed >>> 0;
  return {
    seed,
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    chance(percent) {
      return this.next() * 100 < percent;
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}

/** Parse ?seed= from the page URL; fall back to 7. */
export function seedFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const raw = Number(params.get('seed'));
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 7;
}
