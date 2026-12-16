declare module 'virtual:site-colors' {
  type RGB = [r: number, g: number, b: number];

  export const bgRgb: RGB;
  export const bgElevatedRgb: RGB;
  export const fgRgb: RGB;
  export const fgMutedRgb: RGB;
  export const brandRgb: RGB;
  export const accentRgb: RGB;
  export const brandHex: string;
  export const accentHex: string;
  export const fgHex: string;
  export const fgSubtleHex: string;
  export const highlightHex: string;
}
