'use client';

import { motion } from 'framer-motion';
import { motionConfig, prefersReducedMotion } from '@/lib/motion';

interface StaggerContainerProps {
  children: React.ReactNode;
  staggerDelay?: number;
  className?: string;
}

export function StaggerContainer({
  children,
  staggerDelay = 0.1,
  className = '',
}: StaggerContainerProps) {
  const isReduced = prefersReducedMotion();

  return (
    <motion.div
      className={className}
      variants={motionConfig.containerVariants}
      initial={isReduced ? 'visible' : 'hidden'}
      animate="visible"
      transition={
        isReduced
          ? { duration: 0 }
          : {
              staggerChildren: staggerDelay,
              delayChildren: 0.2,
            }
      }
    >
      {children}
    </motion.div>
  );
}
