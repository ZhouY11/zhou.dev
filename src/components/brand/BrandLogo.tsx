import ElectricLogo from '@/components/reactbits/ElectricLogo';
import Magnet from '@/components/reactbits/Magnet';

interface BrandLogoProps {
  compact?: boolean;
}

export function ZhouBrandMark({ compact = false }: BrandLogoProps) {
  return (
    <ElectricLogo
      compact={compact}
      speed={0.42}
      pulse={0.3}
      interactive={!compact}
      cursorIntensity={0.4}
      cursorRadius={68}
      chaos={0.26}
    />
  );
}

export default function BrandLogo({ compact = false }: BrandLogoProps) {
  if (compact) {
    return <ZhouBrandMark compact />;
  }

  return (
    <Magnet strength={0.12}>
      <a
        href="/"
        aria-label="zhou. 首页"
        className="inline-flex shrink-0 items-center py-1 whitespace-nowrap transition-opacity hover:opacity-95"
      >
        <ZhouBrandMark />
      </a>
    </Magnet>
  );
}
