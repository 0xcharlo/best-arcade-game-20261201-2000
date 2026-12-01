// ── EMBER CORE · seeded random ─────────────────────────────────────────────
// One deterministic generator (mulberry32) behind a small toolbox. The
// whole game runs off a single rng per world, so a fixed seed replays the
// same opening every time — the screenshot scenes and the autopilot sim
// both lean on that.
//
// Nothing in the render path draws from here; the renderer is a pure
// function of (world state, game time), so a frame is reproducible.

/** mulberry32: a tiny, fast seeded PRNG returning floats in [0, 1).
 *  The same seed always yields the same stream, which is what makes a
 *  fixed-seed run (screenshots, autopilot sims) replayable. */
export function mulberry32(seed) {
  // Keep the state as an unsigned 32-bit int and stir it once per draw.
  let state = seed >>> 0;
  return function draw() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), 1 | mixed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** The toolbox the world and the screenshot scenes share. */
export function makeRng(seed) {
  const draw = mulberry32(seed);

  return {
    next: draw,

    // Float in [min, max).
    range(min, max) {
      return min + draw() * (max - min);
    },

    // Whole number in [min, max], both ends included.
    int(min, max) {
      return Math.floor(min + draw() * (max - min + 1));
    },

    // One element of a list, uniformly.
    pick(list) {
      return list[Math.floor(draw() * list.length)];
    },

    // One key of a { key: weight } table, by weight. Falls back to the
    // first key if every weight is zero.
    weighted(weights) {
      const keys = Object.keys(weights);
      let total = 0;
      for (const key of keys) total += weights[key];
      let roll = draw() * total;
      for (const key of keys) {
        roll -= weights[key];
        if (roll <= 0) return key;
      }
      return keys[0];
    },

    // A direction: a uniform angle in [0, 2π).
    angle() {
      return draw() * Math.PI * 2;
    },
  };
}
