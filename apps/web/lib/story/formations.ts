import type { SceneId } from "./state";

/** Deterministic PRNG so formations are identical across renders and tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Point = [number, number, number];

function fill(count: number, gen: (i: number, rand: () => number) => Point, seed: number): Float32Array {
  const rand = mulberry32(seed);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const [x, y, z] = gen(i, rand);
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

const jitter = (rand: () => number, amount: number) => (rand() - 0.5) * amount;

/** 01 The Forward: a message bubble with lines of text inside. */
function forward(count: number): Float32Array {
  return fill(
    count,
    (i, rand) => {
      if (i % 3 === 0) {
        // bubble outline (rounded rectangle perimeter) with a tail
        const t = rand();
        const w = 3.2;
        const h = 1.9;
        const per = 2 * (w + h);
        const d = t * per;
        if (d < w) return [-w / 2 + d, h / 2, jitter(rand, 0.1)];
        if (d < w + h) return [w / 2, h / 2 - (d - w), jitter(rand, 0.1)];
        if (d < 2 * w + h) return [w / 2 - (d - w - h), -h / 2, jitter(rand, 0.1)];
        return [-w / 2, -h / 2 + (d - 2 * w - h), jitter(rand, 0.1)];
      }
      const row = Math.floor(rand() * 4);
      const len = [2.6, 2.4, 2.7, 1.4][row] ?? 2;
      return [-1.35 + rand() * len, 0.55 - row * 0.4 + jitter(rand, 0.04), jitter(rand, 0.1)];
    },
    101,
  );
}

/** 02 The Echo: concentric rings spreading outward. */
function echo(count: number): Float32Array {
  return fill(
    count,
    (i, rand) => {
      const ring = (i % 5) + 1;
      const angle = rand() * Math.PI * 2;
      const r = ring * 0.55 + jitter(rand, 0.06);
      return [Math.cos(angle) * r * 1.3, Math.sin(angle) * r * 0.8, jitter(rand, 0.3)];
    },
    202,
  );
}

/** 03 The Missing Line: rows of text where one row has a visible gap. */
function missingLine(count: number): Float32Array {
  return fill(
    count,
    (_i, rand) => {
      const row = Math.floor(rand() * 6);
      let x = -2.6 + rand() * 5.2;
      if (row === 3 && x > -0.9 && x < 1.1) x = x < 0.1 ? -0.9 - rand() * 0.3 : 1.1 + rand() * 0.3;
      return [x, 1.25 - row * 0.5 + jitter(rand, 0.04), jitter(rand, 0.1)];
    },
    303,
  );
}

/** 04 The Human Cost: a sparse, scattered field. */
function humanCost(count: number): Float32Array {
  return fill(count, (_i, rand) => [jitter(rand, 9), jitter(rand, 5.5), jitter(rand, 3)], 404);
}

/** 05 The Evidence: an ordered lattice. */
function evidence(count: number): Float32Array {
  const cols = Math.ceil(Math.sqrt(count * 1.8));
  return fill(
    count,
    (i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return [-3 + (c / Math.max(1, cols - 1)) * 6, 1.6 - r * (3.2 / Math.max(1, Math.ceil(count / cols) - 1)), 0];
    },
    505,
  );
}

/** 06 Your Turn: a balance scale (mizan). */
function yourTurn(count: number): Float32Array {
  return fill(
    count,
    (i, rand) => {
      const part = i % 4;
      if (part === 0) return [jitter(rand, 4.4), 1.1 + jitter(rand, 0.03), 0]; // beam
      if (part === 1) return [jitter(rand, 0.06), -1.6 + rand() * 2.7, 0]; // post
      const side = part === 2 ? -1 : 1;
      const a = Math.PI * (1 + rand()); // lower half circle for each pan
      return [side * 2.2 + Math.cos(a) * 0.7, 0.2 + Math.sin(a) * 0.35, jitter(rand, 0.05)];
    },
    606,
  );
}

export const FORMATIONS: Record<SceneId, (count: number) => Float32Array> = {
  forward,
  echo,
  "missing-line": missingLine,
  "human-cost": humanCost,
  evidence,
  "your-turn": yourTurn,
};
