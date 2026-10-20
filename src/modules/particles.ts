/**
 * Tiny dependency-free 2D canvas particle engine.
 * Two emitters: a slow ambient dust field for empty surfaces, and a
 * one-shot spark/confetti burst for celebratory moments (e.g. export).
 * All motion honors prefers-reduced-motion and particles are seeded so
 * frames are reproducible.
 */

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

// Deterministic PRNG so a given seed replays the same field.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  sway: number;
}

/** Slow drifting dust motes with a gentle sine sway; wraps at edges. */
export class AmbientField {
  private particles: AmbientParticle[] = [];
  private rng = mulberry32(0x1ce5);
  private time = 0;

  constructor(private count = 46) {
    for (let i = 0; i < count; i++) this.particles.push(this.spawn(true));
  }

  private spawn(anywhere: boolean): AmbientParticle {
    const r = this.rng;
    return {
      x: r(),
      y: anywhere ? r() : 1 + r() * 0.1,
      vx: (r() - 0.5) * 4,
      vy: -(2 + r() * 5),
      size: 0.6 + r() * 1.7,
      alpha: 0.10 + r() * 0.22,
      phase: r() * Math.PI * 2,
      sway: 4 + r() * 10,
    };
  }

  /** Advance the sim by dt seconds (clamped) and draw. */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    const t = (this.time += Math.min(dt, 1 / 30));
    ctx.clearRect(0, 0, w, h);
    for (const p of this.particles) {
      p.x += (p.vx + Math.sin(t * 0.6 + p.phase) * p.sway * 0.15) * dt;
      p.y += p.vy * dt;
      if (p.y < -0.02 || p.x < -0.02 || p.x > 1.02) Object.assign(p, this.spawn(false));
      const tw = 0.75 + 0.25 * Math.sin(t * 1.4 + p.phase);
      ctx.globalAlpha = p.alpha * tw;
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Single static frame for reduced-motion environments. */
  renderStill(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.clearRect(0, 0, w, h);
    for (const p of this.particles) {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  rect: boolean;
}

const BURST_COLORS = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f472b6', '#e2e8f0'];

/** One-shot celebratory burst: rotating rects + dots, gravity + drag. */
export class SparkBurst {
  private particles: BurstParticle[] = [];
  private rng = mulberry32(0xbeef);

  constructor(cx: number, cy: number, n = 90) {
    const r = this.rng;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const s = 160 + r() * 380;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 240,
        life: 1,
        decay: 0.55 + r() * 0.7,
        size: 2 + r() * 4,
        color: BURST_COLORS[(r() * BURST_COLORS.length) | 0],
        rot: r() * Math.PI * 2,
        vr: (r() - 0.5) * 14,
        rect: r() > 0.45,
      });
    }
  }

  get alive(): boolean {
    return this.particles.some((p) => p.life > 0);
  }

  /** Returns false once every particle is dead (caller can stop the loop). */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): boolean {
    ctx.clearRect(0, 0, w, h);
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.vy += 620 * dt;
      p.vx *= 1 - 1.4 * dt;
      p.vy *= 1 - 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.fillStyle = p.color;
      if (p.rect) ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
      else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    void w;
    void h;
    return this.alive;
  }
}
