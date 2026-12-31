import { useEffect, useRef, useState } from 'react';

/**
 * Smooth cubic-out number counter for Hero narrative metrics.
 * Respects `prefers-reduced-motion` and avoids jitter during rapid re-renders.
 */
export function useAnimatedNumber(target: number, durationMs = 560): number {
  const [display, setDisplay] = useState<number>(target);
  const fromRef = useRef<number>(target);

  useEffect(() => {
    if (!Number.isFinite(target)) {
      setDisplay(0);
      fromRef.current = 0;
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || durationMs <= 0) {
      setDisplay(target);
      fromRef.current = target;
      return;
    }

    const startVal = fromRef.current;
    const delta = target - startVal;
    if (Math.abs(delta) < 0.001) {
      setDisplay(target);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + delta * eased;
      setDisplay(current);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
        setDisplay(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      fromRef.current = target;
    };
  }, [target, durationMs]);

  return display;
}
