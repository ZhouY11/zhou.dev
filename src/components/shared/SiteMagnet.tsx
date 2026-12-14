import type { ReactNode } from 'react';

import Magnet from '@/components/reactbits/Magnet';

const settings = {
  action: { padding: 40 },
  brand: { padding: 10 },
  workLink: { padding: 4 },
};

interface Props {
  children: ReactNode;
  variant?: keyof typeof settings;
}

export default function SiteMagnet({ children, variant = 'action' }: Props) {
  return (
    <Magnet
      {...settings[variant]}
      tilt={14}
      scale={1.06}
      magnetStrength={3}
      spring={{ stiffness: 170, damping: 16, mass: 1 }}
      style={{ display: 'inline-flex' }}
      innerClassName="inline-flex has-focus-visible:transform-none! motion-reduce:transform-none! motion-reduce:will-change-auto!"
    >
      {children}
    </Magnet>
  );
}
