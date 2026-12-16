import { bgElevatedRgb, bgRgb, brandRgb, fgMutedRgb, fgRgb } from 'virtual:site-colors';

export const ogConfig = {
  ogImageSite: '/og/site.png',
  fontPaths: [
    './src/assets/fonts/og/NotoSansSC-Regular.ttf',
    './src/assets/fonts/og/NotoSansSC-SemiBold.ttf',
  ],
  bgColor: [bgRgb, bgElevatedRgb],
  borderColor: brandRgb,
  titleColor: fgRgb,
  descriptionColor: fgMutedRgb,
};
