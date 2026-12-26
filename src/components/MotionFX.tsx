import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';

function canHoverFine(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  lift?: number;
  isLight?: boolean;
  onClick?: () => void;
}

/**
 * GPU-accelerated 3D tilt + lift card for fine-pointer devices only.
 * On touch screens / reduced-motion, falls back cleanly to a static card with zero lag.
 */
export function TiltCard({
  children,
  className = '',
  maxTilt = 4.5,
  lift = -4,
  isLight = false,
  onClick,
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [hoverCapable, setHoverCapable] = useState(canHoverFine);
  const hoverEnabled = hoverCapable && !reduced;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onChange = (e: MediaQueryListEvent) => setHoverCapable(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawLift = useMotionValue(0);
  const rawGlowX = useMotionValue(50);
  const rawGlowY = useMotionValue(50);
  const rawGlowOpacity = useMotionValue(0);

  const springCfg = { stiffness: 360, damping: 28, mass: 0.55 };
  const rotateX = useSpring(rawX, springCfg);
  const rotateY = useSpring(rawY, springCfg);
  const y = useSpring(rawLift, springCfg);
  const glowOpacity = useSpring(rawGlowOpacity, { stiffness: 260, damping: 26 });

  const sheen = useMotionTemplate`radial-gradient(360px circle at ${rawGlowX}% ${rawGlowY}%, ${
    isLight ? 'rgba(234, 179, 8, 0.16)' : 'rgba(198, 255, 62, 0.11)'
  }, transparent 62%)`;

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!hoverEnabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawY.set((px - 0.5) * maxTilt * 2);
    rawX.set((0.5 - py) * maxTilt * 2);
    rawLift.set(lift);
    rawGlowX.set(px * 100);
    rawGlowY.set(py * 100);
    rawGlowOpacity.set(1);
  };

  const handleLeave = () => {
    if (!hoverEnabled) return;
    rawX.set(0);
    rawY.set(0);
    rawLift.set(0);
    rawGlowOpacity.set(0);
  };

  if (!hoverEnabled) {
    return (
      <div className={className} onClick={onClick}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseEnter={() => rawGlowOpacity.set(1)}
      onMouseLeave={handleLeave}
      style={{
        rotateX,
        rotateY,
        y,
        transformPerspective: 950,
        transformStyle: 'preserve-3d',
      }}
      className={`forge-tilt-card relative will-change-transform ${className}`}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-10"
        style={{ background: sheen, opacity: glowOpacity }}
      />
      {children}
    </motion.div>
  );
}

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Fast, snappy scroll reveal using GPU-composited opacity + transform.
 * Uses amount: "some" so tall blocks on mobile never stay stuck hidden.
 */
export function ScrollReveal({ children, className = '', delay = 0, y = 18 }: ScrollRevealProps) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.36, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

interface CountUpProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  locale?: string;
}

/**
 * Smooth ease-out numeric count-up via requestAnimationFrame.
 */
export function CountUp({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 780,
  locale = 'en-IN',
}: CountUpProps) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const prevRef = useRef(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      prevRef.current = value;
      return;
    }
    const startVal = prevRef.current;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out for crisp deceleration
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (value - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
        prevRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration, reduced]);

  const shown = reduced ? value : display;
  const formatted =
    decimals > 0
      ? shown.toLocaleString(locale, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(shown).toLocaleString(locale);

  return (
    <>
      {prefix}
      {formatted}
      {suffix}
    </>
  );
}

interface PageTransitionProps {
  pageKey: string;
  children: ReactNode;
}

export function PageTransition({ pageKey, children }: PageTransitionProps) {
  const reduced = useReducedMotion();
  if (reduced) return <div key={pageKey}>{children}</div>;
  return (
    <motion.div
      key={pageKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

