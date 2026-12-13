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

/** Parse ?seed= from the page URL; fall back to 7. A word works too: it is hashed. */
export function seedFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const raw = params.get('seed');
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) return Math.floor(num);
  if (raw) {
    let h = 2166136261;
    for (let i = 0; i < raw.length; i += 1) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 7;
  }
  return 7;
}
