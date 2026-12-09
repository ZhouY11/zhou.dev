import themeTokens from '@/styles/tokens.css?raw';

type RGBColor = [r: number, g: number, b: number];

// Build-time bridge: OG images read the same semantic palette as browser UI.
function siteColor(name: 'bg' | 'bg-elevated' | 'brand' | 'fg' | 'fg-muted'): RGBColor {
  const hex = themeTokens.match(new RegExp(`--site-${name}:\\s*#([\\da-f]{6});`, 'i'))?.[1];
  if (!hex) throw new Error(`Missing six-digit hex theme token: --site-${name}`);

  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

export const ogConfig = {
  ogImageSite: '/og/site.png',
  fontPaths: [
    './src/assets/fonts/og/NotoSansSC-Regular.ttf',
    './src/assets/fonts/og/NotoSansSC-SemiBold.ttf',
  ],
  bgColor: [siteColor('bg'), siteColor('bg-elevated')] as [RGBColor, RGBColor],
  borderColor: siteColor('brand'),
  titleColor: siteColor('fg'),
  descriptionColor: siteColor('fg-muted'),
};
