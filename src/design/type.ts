import { APP_FONT } from '@/design/app-font';
import { OWL_BODY_FACES } from '@/design/owl-tokens';
import { STUDENT_LOOK } from '@/design/scope';
import { FONT_OPTIONS, type FontFaces } from '@/design/tokens';

/**
 * The student look's body faces, for StyleSheets in student-only screens
 * (weight comes from the face, never fontWeight): Nunito in the owl look,
 * the neo font (Chivo) otherwise. Student-only screens always render in the
 * student look, so the build-time flag is enough here.
 */
export const face: FontFaces = STUDENT_LOOK === 'owl' ? OWL_BODY_FACES : FONT_OPTIONS[APP_FONT];
