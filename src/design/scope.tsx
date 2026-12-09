import React, { createContext, useContext, type PropsWithChildren } from 'react';
import { APP_FONT } from '@/design/app-font';
import type { FontOption } from '@/design/tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';

// Which look a part of the app uses: the student login gets the student look
// (owl, or neobrutalism behind the flag below), teacher and tuition keep the
// classic one exactly. Set once at the root from the signed-in role; the kit
// reads it and renders one look or the other, so screens never fork per role.

export type Design = 'classic' | 'neo' | 'owl';

/**
 * THE switch for the student look. 'owl' is the Owl theme (design/owl-handoff);
 * 'neo' brings back neobrutalism; 'classic' turns the student look off (the
 * kit and shared screens render classic for students too). Teacher and
 * tuition are classic whatever this says.
 */
export const STUDENT_LOOK: Design = 'owl';

/**
 * The owl look is light only until owlDark is designed into the screens: a
 * student with dark mode on still gets owl light. Flip once dark is done.
 */
export const OWL_DARK_READY = false;

/**
 * The look for teacher and tuition logins: 'owl' gives them the owl theme's
 * colours, fonts, cards, buttons and tab bar, kept plain (no owl pictures, no
 * extra animation: see `plainForRole`); 'classic' brings back their old look.
 */
export const STAFF_LOOK: Design = 'owl';

export const designForRole = (role?: string | null): Design => (role === 'student' ? STUDENT_LOOK : STAFF_LOOK);

/** Teacher and tuition: the theme without owl pictures or extra animation. */
export const plainForRole = (role?: string | null) => role !== 'student';

type Scope = { design: Design; dark?: boolean; font?: FontOption; plain?: boolean };
const DesignContext = createContext<Scope>({ design: 'classic' });

/**
 * `dark` forces light or dark inside (the style preview); otherwise the app's appearance setting applies.
 * `font` picks one of the neo look's candidate families (the style preview compares them).
 */
export function DesignProvider({ design, dark, font, plain, children }: PropsWithChildren<{ design: Design; dark?: boolean; font?: FontOption; plain?: boolean }>) {
  return <DesignContext.Provider value={{ design, dark, font, plain }}>{children}</DesignContext.Provider>;
}

/**
 * Plain mode (teacher and tuition in the owl theme): no owl pictures (owls
 * render nothing; empty and error states use an icon), no moon or stars in
 * the header, no entrance animation, no springy presses or animated bars.
 */
export const usePlainLook = () => !!useContext(DesignContext).plain;

/** The neo look's font family for this part of the tree. */
export const useFontOption = (): FontOption => useContext(DesignContext).font ?? APP_FONT;

export const useDesign = () => useContext(DesignContext).design;

/** True in either student look (owl or neo): for code that only cares that it isn't classic. */
export const useStudentLook = () => useContext(DesignContext).design !== 'classic';

/** Dark mode for this part of the tree. */
export function useIsDark() {
  const { dark: forced, design } = useContext(DesignContext);
  const scheme = useColorScheme();
  if (forced !== undefined) return forced;
  if (design === 'owl' && !OWL_DARK_READY) return false;
  return scheme === 'dark';
}
