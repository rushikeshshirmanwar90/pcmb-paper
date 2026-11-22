import { Chivo_400Regular } from '@expo-google-fonts/chivo/400Regular';
import { Chivo_500Medium } from '@expo-google-fonts/chivo/500Medium';
import { Chivo_600SemiBold } from '@expo-google-fonts/chivo/600SemiBold';
import { Chivo_700Bold } from '@expo-google-fonts/chivo/700Bold';
import { Chivo_800ExtraBold } from '@expo-google-fonts/chivo/800ExtraBold';
import { Fredoka_600SemiBold } from '@expo-google-fonts/fredoka/600SemiBold';
import { Fredoka_700Bold } from '@expo-google-fonts/fredoka/700Bold';
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import type { FontOption } from '@/design/tokens';

// THE ONE PLACE for the student looks' font files.
//
// Neo: one family. To swap it, change APP_FONT to another key of FONT_OPTIONS
// (tokens.ts) and import that family's five faces below instead (the dev
// style preview compares them all).
//
// Owl: Fredoka for headings and numbers, Nunito for everything else (the face
// names are in owl-tokens.ts OwlFont). fonts.ts loads only the set for the
// look STUDENT_LOOK picks (design/scope.tsx).

export const APP_FONT: FontOption = 'chivo';

export const NEO_FONT_FILES = { Chivo_400Regular, Chivo_500Medium, Chivo_600SemiBold, Chivo_700Bold, Chivo_800ExtraBold };

export const OWL_FONT_FILES = { Fredoka_600SemiBold, Fredoka_700Bold, Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold };
