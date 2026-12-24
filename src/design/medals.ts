// Medal colours for the weekly league's top 3 (gold, silver, bronze), in every look and both themes.
// The look palettes have no medal roles (and borrowing warning/danger would turn bronze red in the
// classic look), so the three live here as tokens. Fill + ink pairs meet 4.5:1 contrast.
import type { Medal } from '@/engagement/league-format';

type MedalTone = { fill: string; ink: string; ring: string };

const LIGHT: Record<Exclude<Medal, null>, MedalTone> = {
  gold: { fill: '#F5B82E', ink: '#2A1C05', ring: '#C98E12' },
  silver: { fill: '#DCE1EA', ink: '#2E3A52', ring: '#9AA5BA' },
  bronze: { fill: '#E9B48A', ink: '#4A2410', ring: '#B9773F' },
};

const DARK: Record<Exclude<Medal, null>, MedalTone> = {
  gold: { fill: '#F5B82E', ink: '#1E1504', ring: '#FFCF5C' },
  silver: { fill: '#AEB7C7', ink: '#141A26', ring: '#D3DAE6' },
  bronze: { fill: '#D08B58', ink: '#1F0E04', ring: '#E8AA7A' },
};

/** The fill, text and ring colours of a medal; null for ranks below 3. */
export const medalTone = (medal: Medal, dark: boolean): MedalTone | null => (medal ? (dark ? DARK : LIGHT)[medal] : null);
