/**
 * The pencil scribble behind the hero: a page of hand-drawn loops, dense and overlapping, drawn
 * from a fixed seed so the server and the browser produce the same picture (no hydration
 * mismatch) and every visit looks the same. Colours come from `currentColor`, so the theme owns
 * them and this file holds no colour of its own.
 */

import { useDarkTheme } from './darkTheme';

const WIDTH = 1200;
const HEIGHT = 700;
const LOOPS = 1500;
const STROKES = 240;

/** Deterministic PRNG: same seed, same scribble, every render. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

const round = (value: number): string => value.toFixed(1);

/**
 * One loop: four jittered points around an ellipse, joined by quadratic curves through their
 * midpoints. That reads as the pen going round and closing, which is what the reference page is
 * made of, without needing a real handwriting font.
 */
function loop(rng: () => number): string {
  const cx = rng() * WIDTH;
  const cy = rng() * HEIGHT;
  const rx = 4 + rng() * 13;
  const ry = 26 + rng() * 88;
  const tilt = (rng() - 0.5) * 0.8;

  const points = [0, 1, 2, 3].map((index) => {
    const angle = (index / 4) * Math.PI * 2 + tilt;
    const wobbleX = 1 + (rng() - 0.5) * 0.5;
    const wobbleY = 1 + (rng() - 0.5) * 0.4;
    return {
      x: cx + Math.cos(angle) * rx * wobbleX,
      y: cy + Math.sin(angle) * ry * wobbleY,
    };
  });

  const start = mid(points[3], points[0]);
  let path = `M${round(start.x)} ${round(start.y)}`;
  for (let index = 0; index < 4; index += 1) {
    const point = points[index];
    const next = mid(point, points[(index + 1) % 4]);
    path += `Q${round(point.x)} ${round(point.y)} ${round(next.x)} ${round(next.y)}`;
  }
  return `${path}Z`;
}

/** A few straight-ish strokes, so the page reads as writing and not only as circles. */
function stroke(rng: () => number): string {
  const x = rng() * WIDTH;
  const y = rng() * HEIGHT;
  const length = 18 + rng() * 90;
  const drift = (rng() - 0.5) * 24;
  return `M${round(x)} ${round(y)}Q${round(x + drift / 2)} ${round(y + length / 2)} ${round(x + drift)} ${round(y + length)}`;
}

const rng = seeded(20261030);
const LOOPS_PATH = Array.from({ length: LOOPS }, () => loop(rng)).join('');
const STROKES_PATH = Array.from({ length: STROKES }, () => stroke(rng)).join('');

export function Sketch() {
  const dark = useDarkTheme();
  return (
    <div className="land-sketch" data-dark={dark ? 'yes' : 'no'} aria-hidden="true">
      <svg
        className="land-sketch__svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <path className="land-sketch__loops" d={LOOPS_PATH} />
        <path className="land-sketch__strokes" d={STROKES_PATH} />
      </svg>
    </div>
  );
}
