import { useFonts } from 'expo-font';
import { NEO_FONT_FILES, OWL_FONT_FILES } from '@/design/app-font';
import { STUDENT_LOOK } from '@/design/scope';

/**
 * The fonts the student look needs (owl: Fredoka + Nunito; neo: Chivo; classic: none, the system font).
 * While the owl migration is under way, Chivo loads with owl too: student screens not yet moved
 * still render neo-kit pieces. Drop NEO_FONT_FILES from the owl line once no screen imports neo-kit.
 */
const FILES = STUDENT_LOOK === 'owl' ? { ...OWL_FONT_FILES, ...NEO_FONT_FILES } : STUDENT_LOOK === 'neo' ? NEO_FONT_FILES : {};

/**
 * Loads the student look's fonts (design/app-font.ts) at startup. Bundled
 * files, so it's quick and needs no network. True once loaded or failed:
 * text falls back to the system font rather than waiting forever.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(FILES);
  return loaded || !!error;
}
