import { Owl, softShadow } from '@/design/owl-tokens';
import { STUDENT_LOOK } from '@/design/scope';
import { hardShadow, Neo } from '@/design/tokens';

// Shape values for StyleSheets in student-only screens, in whichever student
// look STUDENT_LOOK picks (like design/type.ts `face`). Student-only screens
// always render in the student look, so the build-time flag is enough here;
// shared code reads the look from the scope instead (design/look.ts).
//   owl: 1.5px beige outlines, 1px dividers, radius 22 cards / 16 boxes / 12 tiles,
//        the soft warm shadow, no shadow space, links without underline.
//   neo: 2px ink outlines and dividers, the hard offset shadow and its space,
//        underlined links.
// Outline colours come from `palette.border` (beige in owl, ink in neo).

const OWL = STUDENT_LOOK === 'owl';

export const shape = {
  owl: OWL,
  /** Outlines of boxes, inputs, chips. */
  border: OWL ? Owl.border.card : Neo.border.width,
  /** Dividers between rows and under bars. */
  divider: OWL ? 1 : Neo.border.width,
  radius: OWL ? { xs: 8, sm: Owl.radius.tile, md: Owl.radius.input, lg: Owl.radius.card, xl: Owl.radius.sheet, button: Owl.radius.button, full: 999 } : Neo.radius,
  /** Space kept for a hard shadow (none in owl: its shadow is soft and takes no room). */
  shadow: OWL ? { sm: 0, md: 0, lg: 0 } : Neo.shadow,
  /** Text links: owl colours them (slate), neo underlines them. */
  link: (OWL ? 'none' : 'underline') as 'none' | 'underline',
};

/** A box's shadow: owl's soft warm one, or neo's hard offset in `color`. */
export const edgeShadow = (size: 'sm' | 'md' | 'lg', color: string) => (OWL ? softShadow() : hardShadow(Neo.shadow[size], color));
