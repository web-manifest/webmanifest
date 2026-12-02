export * from './index.cjs';

export interface Image {
  width: number;
  height: number;
  /** 8-bit RGBA pixels, row by row. */
  data: Uint8Array;
}

export function generateIcons(
  input: string | Uint8Array,
  outDir: string,
  options?: { background?: string; maskablePadding?: number; urlPrefix?: string },
): Promise<{ files: string[]; icons: { src: string; sizes: string; type: string; purpose?: string }[]; warnings: string[] }>;

export function decodePng(input: Uint8Array): Image;
export function encodePng(image: Image): Uint8Array;
export function resize(image: Image, width: number, height: number): Image;
export function placeOnSquare(image: Image, size: number, options?: { padding?: number; background?: string }): Image;
export function parseHexColor(value: string): [number, number, number, number];
export function encodeIco(pngs: { size: number; png: Uint8Array }[]): Uint8Array;
