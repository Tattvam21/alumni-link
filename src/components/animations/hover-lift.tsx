'use client';

import { motion } from 'framer-motion';
import { prefersReducedMotion } from '@/lib/motion';

interface HoverLiftProps {
  children: React.ReactNode;
  className?: string;
}

export function HoverLift({ children, className = '' }: HoverLiftProps) {
  const isReduced = prefersReducedMotion();

  return (
    <motion.div
      className={className}
      whileHover={isReduced ? {} : { y: -4 }}
      transition={isReduced ? { duration: 0 } : { duration: 0.2 }}
    >
      {children}
    </motion.div>
  );
}
