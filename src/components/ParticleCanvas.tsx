import React, { useEffect, useRef } from 'react';
import { AmbientField, SparkBurst, prefersReducedMotion } from '../modules/particles';

interface ParticleCanvasProps {
  variant: 'ambient' | 'burst';
  /** Burst origin in fractions of the canvas (0..1). Ambient ignores this. */
  origin?: { x: number; y: number };
  /** Called once when a burst finishes. */
  onDone?: () => void;
  className?: string;
}

/**
 * Absolutely-positioned overlay canvas driven by the particle engine.
 * pointer-events-none — never intercepts interaction. Reduced-motion users
 * get a static field (ambient) or no effect (burst).
 */
export const ParticleCanvas: React.FC<ParticleCanvasProps> = ({
  variant,
  origin = { x: 0.5, y: 0.55 },
  onDone,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let raf = 0;
    let disposed = false;
    const field = variant === 'ambient' ? new AmbientField() : null;

    const cw = () => canvas.clientWidth;
    const ch = () => canvas.clientHeight;

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Resizing clears the buffer — repaint the static field so
      // RO's initial/later callbacks never leave the canvas blank.
      if (field && reduced) field.renderStill(ctx, w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    if (variant === 'ambient' && field) {
      if (!reduced) {
        let prev = performance.now();
        const loop = (now: number) => {
          if (disposed) return;
          const dt = (now - prev) / 1000;
          prev = now;
          field.render(ctx, cw(), ch(), dt);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      }
    } else {
      if (reduced) {
        onDoneRef.current?.();
      } else {
        const burst = new SparkBurst(cw() * origin.x, ch() * origin.y);
        let prev = performance.now();
        const loop = (now: number) => {
          if (disposed) return;
          const dt = (now - prev) / 1000;
          prev = now;
          const alive = burst.render(ctx, cw(), ch(), dt);
          if (alive) raf = requestAnimationFrame(loop);
          else onDoneRef.current?.();
        };
        raf = requestAnimationFrame(loop);
      }
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [variant, origin.x, origin.y]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
};
