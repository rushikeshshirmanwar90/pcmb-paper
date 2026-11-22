import { StyleSheet, type ViewStyle } from 'react-native';
import { Owl, softShadow } from '@/design/owl-tokens';
import { neoAppPalette, owlAppPalette } from '@/design/palette';
import { useDesign, useIsDark } from '@/design/scope';
import { hardShadow, Neo } from '@/design/tokens';

type Radius = keyof typeof Neo.radius;
type Shadow = keyof typeof Neo.shadow | 'none';

/** Owl radius for each neo role: small marks 12, inputs 16, cards 22, pills full. */
const OWL_RADIUS: Record<Radius, number> = { xs: 8, sm: Owl.radius.tile, md: Owl.radius.input, lg: Owl.radius.card, xl: Owl.radius.sheet, button: Owl.radius.button, full: 999 };

/**
 * Styles for code that renders in every look (kit pieces, shared screens):
 * each helper returns null in the classic look, so classic screens stay
 * exactly as they were; the student look's frame in neo or owl.
 *   style={[styles.card, look.frame('lg', 'md')]}
 *
 * `neo` / `owl` say which student look is on, for details only one of them
 * has (neo's underlined links and ink borders stay neo-only).
 */
export function useLook() {
  const design = useDesign();
  const neo = design === 'neo';
  const owl = design === 'owl';
  const dark = useIsDark();
  const ink = neoAppPalette(dark).ink;
  const beige = owlAppPalette(dark).owl.border;
  /** Neo: a 2px ink outline with a hard shadow (its space kept with margins). Owl: 1.5px beige border and the soft shadow. */
  const frame = (radius: Radius = 'lg', shadow: Shadow = 'md'): ViewStyle | null => {
    if (owl) return { borderWidth: Owl.border.card, borderColor: beige, borderRadius: OWL_RADIUS[radius], ...(shadow === 'none' ? null : (softShadow(dark) as ViewStyle)) };
    if (!neo) return null;
    const s = shadow === 'none' ? 0 : Neo.shadow[shadow];
    return { borderWidth: Neo.border.width, borderColor: ink, borderRadius: Neo.radius[radius], marginRight: s, marginBottom: s, ...(hardShadow(s, ink) as ViewStyle) };
  };
  /** An outline with no shadow (chips, inner boxes, inputs inside a card). */
  const outline = (radius: Radius = 'md'): ViewStyle | null =>
    owl ? { borderWidth: Owl.border.input, borderColor: beige, borderRadius: OWL_RADIUS[radius] } : neo ? { borderWidth: Neo.border.width, borderColor: ink, borderRadius: Neo.radius[radius] } : null;
  /** Dividers: neo 2px ink; owl 1px beige. */
  const rule = (side: 'top' | 'bottom' = 'top'): ViewStyle | null => {
    if (!neo && !owl) return null;
    const width = owl ? 1 : Neo.border.width;
    const color = owl ? beige : ink;
    return side === 'top' ? { borderTopWidth: width, borderTopColor: color } : { borderBottomWidth: width, borderBottomColor: color };
  };
  /** Radius by role in the student look; null keeps the classic value. */
  const radius = (role: Radius): ViewStyle | null => (owl ? { borderRadius: OWL_RADIUS[role] } : neo ? { borderRadius: Neo.radius[role] } : null);
  /** Lifts overflow: hidden (it would clip the neo hard shadow). */
  const unclip: ViewStyle | null = neo ? { overflow: 'visible' } : null;
  return { neo, owl, ink, frame, outline, rule, radius, unclip, hairline: neo ? Neo.border.width : owl ? 1 : StyleSheet.hairlineWidth };
}
