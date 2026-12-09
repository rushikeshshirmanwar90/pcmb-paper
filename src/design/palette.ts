import { getPalette, type PaletteTokens } from '@/constants/theme';
import { owlColors, toOwlAppPalette, type OwlColors } from '@/design/owl-tokens';
import { neoColors, toAppPalette, type NeoColors } from '@/design/tokens';

/** The student look in the app's own palette names, plus the preset's extras (highlight, onAccent…). */
export type NeoPalette = PaletteTokens & NeoColors;

const cache: Partial<Record<'light' | 'dark', NeoPalette>> = {};

export function neoAppPalette(dark: boolean): NeoPalette {
  const key = dark ? 'dark' : 'light';
  return (cache[key] ??= toAppPalette(getPalette(dark), neoColors(dark)));
}

/** The owl look in the app's palette names (and the neo names), with the exact owl tokens under `owl`. */
export type OwlPalette = PaletteTokens & NeoColors & { owl: OwlColors };

const owlCache: Partial<Record<'light' | 'dark', OwlPalette>> = {};

export function owlAppPalette(dark: boolean): OwlPalette {
  const key = dark ? 'dark' : 'light';
  return (owlCache[key] ??= toOwlAppPalette(getPalette(dark), owlColors(dark)) as OwlPalette);
}
