import type { ReactNode } from 'react';

import SpotlightCard from '@/components/reactbits/SpotlightCard';
import { cn } from '@/lib/utils';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
}

export default function GlassCard({ children, className }: GlassCardProps) {
  return (
    <SpotlightCard
      className={cn('glass-card rounded-surface! p-0!', className)}
      spotlightColor="var(--glass-card-spotlight, var(--site-brand))"
      spotlightSize={300}
      intensity={0.14}
      softness={0.85}
      borderGlow={0.48}
      proximity={0}
      flare={false}
    >
      {children}
    </SpotlightCard>
  );
}
