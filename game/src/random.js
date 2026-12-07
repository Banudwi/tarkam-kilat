// Seeded random numbers (mulberry32) so ?seed=N always stages the same
// screenshot scene, and the title-screen backdrop never repeats a pattern
// identically between visits. No Math.random() inside the simulation.

/** A small, fast, seedable PRNG. `seed` is any 32-bit integer. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a seeded random function. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one item from an array with a seeded random function. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** Fisher-Yates shuffle of a copy, driven by a seeded random function. */
export function shuffle(random, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
