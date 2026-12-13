'use client';

import { motion, useReducedMotion } from 'framer-motion';

/**
 * ConsentGuard mark: a shield with a check, drawn with a gradient stroke.
 * `animate` plays a one-time draw-in (used on the login hero).
 */
export function LogoMark({ size = 36, animate = false, className = '' }: { size?: number; animate?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const draw = animate && !reduce;
  const shield = 'M32 4 L56 12 V30 C56 46 46 56 32 61 C18 56 8 46 8 30 V12 Z';
  const check = 'M22 32 L29 39 L43 24';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role="img" aria-label="ConsentGuard logo">
      <defs>
        <linearGradient id="cg-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <motion.path d={shield} fill="url(#cg-grad)" initial={draw ? { opacity: 0, scale: 0.9 } : false} animate={{ opacity: 1, scale: 1 }} style={{ transformOrigin: '32px 32px' }} transition={{ duration: 0.6, ease: 'easeOut' }} />
      <motion.path
        d={check}
        fill="none"
        stroke="#ffffff"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray="1 1"
        initial={draw ? { strokeDashoffset: 1 } : false}
        animate={{ strokeDashoffset: 0 }}
        transition={{ duration: 0.7, delay: draw ? 0.5 : 0, ease: 'easeInOut' }}
      />
    </svg>
  );
}
