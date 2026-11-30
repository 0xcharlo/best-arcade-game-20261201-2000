// Seeded random numbers (mulberry32) plus the small helpers the world and
// the screenshot scenes share. The game runs on one rng per world, so a
// fixed seed replays the same opening every time.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    // Weighted pick: weights is { key: weight }.
    weighted(weights) {
      let total = 0;
      for (const k of Object.keys(weights)) total += weights[k];
      let roll = next() * total;
      for (const k of Object.keys(weights)) {
        roll -= weights[k];
        if (roll <= 0) return k;
      }
      return Object.keys(weights)[0];
    },
    angle() {
      return next() * Math.PI * 2;
    },
  };
}
