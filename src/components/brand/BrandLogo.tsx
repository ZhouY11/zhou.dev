import ElectricLogo from '@/components/brand/ElectricLogo';
import SiteMagnet from '@/components/shared/SiteMagnet';

interface BrandLogoProps {
  compact?: boolean;
  animated?: boolean;
  isHome?: boolean;
}

export function ZhouBrandMark({
  compact = false,
  animated = true,
}: Pick<BrandLogoProps, 'compact' | 'animated'>) {
  const effectsEnabled = animated && !compact;

  return (
    <ElectricLogo
      compact={compact}
      animated={effectsEnabled}
      speed={0.42}
      pulse={0.3}
      interactive={effectsEnabled}
      cursorIntensity={0.4}
      cursorRadius={68}
      chaos={0.26}
    />
  );
}

export default function BrandLogo({
  compact = false,
  animated = true,
  isHome = false,
}: BrandLogoProps) {
  if (compact) {
    return <ZhouBrandMark compact animated={false} />;
  }

  return (
    <SiteMagnet variant="brand">
      <a
        href="/"
        aria-label="zhou. 首页"
        data-home-section={isHome ? 'hero' : undefined}
        className="inline-flex shrink-0 items-center py-1 whitespace-nowrap transition-opacity hover:opacity-95"
      >
        <ZhouBrandMark animated={animated} />
      </a>
    </SiteMagnet>
  );
}
