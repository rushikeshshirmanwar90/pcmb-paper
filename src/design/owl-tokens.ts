// Owl theme — design tokens from the "PCMB Paper — Owl Theme Redesign" canvas.
// Plain TypeScript, no React Native imports. Values are exact from the design.
// Light is the one to ship first; dark is here so the shape stays the same later.

export type OwlColors = {
  bg: string;          // page background
  surface: string;     // cards, inputs, sheets
  surface2: string;    // inner boxes, segmented-control track, inactive tiles
  ink: string;         // all main text
  muted: string;       // secondary text (passes 4.5:1 on bg and surface)
  border: string;      // 1.5px card / input borders, dividers
  primary: string;     // the ONE filled main button per screen, active segment
  onPrimary: string;
  gold: string;        // active tab pill, secondary filled button, answered state
  onGold: string;
  goldSoft: string; goldInk: string;     // gold chip bg / text
  orange: string; orangeSoft: string; orangeInk: string; // "Closes soon", marked, XP loss
  green: string; greenSoft: string; greenInk: string;    // done, correct, saved
  slateSoft: string; slateInk: string;   // subject chips, links, "Next"
  tile: string; tileInk: string;         // icon tiles + soft buttons ("Learn more" style)
  tab: string;         // tab bar / bottom action bar background
  sky: string;         // header band background (light: flat colour)
  track: string;       // progress bar track
  star: string;        // decorative stars
  dot: string;         // notification dot
};

export const owlLight: OwlColors = {
  bg: '#FFF8EE', surface: '#FFFFFF', surface2: '#FBEFDC',
  ink: '#1B2340', muted: '#655D4E', border: '#EEDDC2',
  primary: '#16213E', onPrimary: '#FFFFFF',
  gold: '#F5B82E', onGold: '#2A1C05', goldSoft: '#FFF0C9', goldInk: '#7A4A2A',
  orange: '#E8711E', orangeSoft: '#FDE3CE', orangeInk: '#A3440A',
  green: '#2E8B57', greenSoft: '#DDF1E5', greenInk: '#22693F',
  slateSoft: '#E6E9F5', slateInk: '#3F4C7E',
  tile: '#F7E6CC', tileInk: '#16213E',
  tab: '#FFFFFF', sky: '#FFF0D6', track: '#F1E3CC',
  star: '#F5B82E', dot: '#E8711E',
};

// Dark (for later). sky is a gradient in the design: #070D22 → #142453 top-to-bottom,
// with a warm moon glow rgba(255,214,110,0.30) at the top-right.
export const owlDark: OwlColors = {
  bg: '#0A1128', surface: '#121C3A', surface2: '#1A274E',
  ink: '#FBF3E4', muted: '#B4BCD3', border: '#25365F',
  primary: '#F5B82E', onPrimary: '#1E1504',
  gold: '#F5B82E', onGold: '#1E1504', goldSoft: 'rgba(245,184,46,0.15)', goldInk: '#FFCF5C',
  orange: '#FF9A57', orangeSoft: 'rgba(255,145,77,0.16)', orangeInk: '#FFAA70',
  green: '#5FD08F', greenSoft: 'rgba(105,219,155,0.15)', greenInk: '#86E6B0',
  slateSoft: 'rgba(160,176,240,0.16)', slateInk: '#BCC7F5',
  tile: '#1A274E', tileInk: '#FBF3E4',
  tab: '#0E1733', sky: '#14204A', track: '#24345E',
  star: '#FFE29A', dot: '#F5B82E',
};

export const Owl = {
  radius: { chip: 999, button: 999, input: 16, tile: 12, card: 22, sheet: 28, header: 32, hero: 40 },
  border: { card: 1.5, input: 1.5 },
  // Soft, warm shadow (NOT the hard neobrutalism shadow).
  shadow: {
    light: { color: '#7A4A2A', opacity: 0.10, radius: 18, offsetY: 6, elevation: 3 },
    dark: { color: '#020614', opacity: 0.55, radius: 28, offsetY: 10, elevation: 6 },
  },
  // Gold glow under the primary button / active tab in DARK only.
  glow: { color: '#F5B82E', opacity: 0.35, radius: 24, offsetY: 8 },
  space: { screenX: 18, cardPad: 16, gap: 10, sectionTop: 22, sectionBottom: 10 },
  size: { button: 48, buttonCompact: 40, input: 52, iconTile: 40, tabPill: { w: 52, h: 34 }, touchMin: 44 },
};

// Fonts: Fredoka (headings, numbers) + Nunito (everything else).
// npx expo install @expo-google-fonts/fredoka @expo-google-fonts/nunito
export const OwlFont = {
  heading: { semibold: 'Fredoka_600SemiBold', bold: 'Fredoka_700Bold' },
  body: { regular: 'Nunito_400Regular', semibold: 'Nunito_600SemiBold', bold: 'Nunito_700Bold', heavy: 'Nunito_800ExtraBold' },
};

export const OwlType = {
  screenTitle: { font: 'heading.semibold', size: 30, lineHeight: 33 },
  cardTitle: { font: 'heading.semibold', size: 21, lineHeight: 25 },
  sectionTitle: { font: 'heading.semibold', size: 19, lineHeight: 24 },
  bigNumber: { font: 'heading.semibold', size: 22, lineHeight: 24 },
  body: { font: 'body.semibold', size: 15, lineHeight: 21 },
  bodyStrong: { font: 'body.heavy', size: 15, lineHeight: 21 },
  meta: { font: 'body.regular', size: 13, lineHeight: 18 },
  overline: { font: 'body.heavy', size: 12, lineHeight: 16, letterSpacing: 0.7, uppercase: true },
  chip: { font: 'body.heavy', size: 12, lineHeight: 16 },
  button: { font: 'body.heavy', size: 15, lineHeight: 20 },
  tabLabel: { font: 'body.heavy', size: 11, lineHeight: 14 },
  question: { font: 'body.semibold', size: 17, lineHeight: 26 },
};

// Which owl goes where. Test module (instructions, question, palette, submit, paused)
// uses STILL images only — no idle animation there.
export const OwlMood = {
  login: 'hero', home: 'wink', tests: 'reading', syllabus: 'grad', practice: 'hello',
  profile: 'heart', result: 'cheer', resultLoss: 'sad', empty: 'sleep', error: 'confused',
  testInstructions: 'reading', testQuestion: 'reading', testSubmit: 'confused', testPaused: 'sad',
} as const;

// ─── App wiring (added in the app; everything above is the handoff, verbatim) ──

/** The app's classic palette keys, pointed at the owl look by meaning (as tokens.ts toAppPalette does for neo). */
type NeoKeys =
  | 'canvas' | 'surface' | 'subtle' | 'zebra' | 'ink' | 'inkSoft' | 'onAccent' | 'onInk'
  | 'primary' | 'primarySoft' | 'success' | 'successSoft' | 'danger' | 'dangerSoft' | 'dangerInk'
  | 'warning' | 'warningSoft' | 'violet' | 'violetSoft' | 'info' | 'infoSoft' | 'highlight' | 'doodle' | 'tabBar';

/**
 * Classic names (so `palette.border`, `palette.mutedForeground`… keep working in
 * student screens) and the neo preset's names (so code written for neo reads
 * sensible colours), plus the exact owl tokens under `owl` (owl's `muted` is a
 * text colour, classic `muted` is a fill, so they can't share one namespace).
 *   primary → navy (the one main button) · primarySoft → tile (soft buttons, icon tiles)
 *   warning → gold · danger → orange (calm: the owl look has no red) · violet → slate
 */
export function toOwlAppPalette<P extends Record<string, string>>(classic: P, o: OwlColors): P & Record<NeoKeys, string> & { owl: OwlColors } {
  const mapped: Record<string, string> = {
    ...classic,
    primary: o.primary, primaryHover: o.primary, primarySoft: o.tile, primaryBorder: o.border, primaryInk: o.tileInk, onPrimary: o.onPrimary,
    tabSelected: o.ink, brand: o.gold, secondary: o.surface2,
    background: o.bg, card: o.surface, cardForeground: o.ink, popover: o.surface,
    sidebar: o.surface, sidebarForeground: o.ink, sidebarHover: o.surface2, sidebarActive: o.goldSoft, sidebarBorder: o.border,
    foreground: o.ink, mutedForeground: o.muted, muted: o.surface2,
    border: o.border, borderStrong: o.border, input: o.border, line: o.border,
    success: o.green, successSoft: o.greenSoft, successBorder: o.border, successInk: o.greenInk,
    warning: o.gold, warningSoft: o.goldSoft, warningBorder: o.border, warningInk: o.goldInk,
    danger: o.orange, dangerSoft: o.orangeSoft, dangerBorder: o.border, dangerInk: o.orangeInk,
    violet: o.slateInk, violetSoft: o.slateSoft, violetBorder: o.border,
    white: o.onPrimary, ink: o.ink, inkSoft: o.muted, mutedText: o.muted,
    canvas: o.bg, surface: o.surface, subtle: o.surface2,
    // neo-only names
    zebra: o.surface2, onAccent: o.onGold, onInk: o.bg, info: o.slateInk, infoSoft: o.slateSoft,
    highlight: o.gold, doodle: o.star, tabBar: o.tab,
  };
  return { ...(mapped as P & Record<NeoKeys, string>), owl: o };
}

/** Light ships first; dark returns the same shape once owlDark is designed into the screens. */
export const owlColors = (dark: boolean): OwlColors => (dark ? owlDark : owlLight);

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** The soft warm card shadow as a boxShadow (blur needs the New Architecture, which SDK 58 always uses). */
export const softShadow = (dark = false) => {
  const s = dark ? Owl.shadow.dark : Owl.shadow.light;
  return { boxShadow: `0px ${s.offsetY}px ${s.radius}px 0px ${rgba(s.color, s.opacity)}` };
};

// ─── Type ──────────────────────────────────────────────────────────────────

/** Nunito by weight, for text that only sets fontWeight (Android ignores fontWeight on custom fonts). */
export const OWL_BODY_FACES = {
  regular: OwlFont.body.regular, medium: OwlFont.body.semibold, semibold: OwlFont.body.semibold, bold: OwlFont.body.bold, heavy: OwlFont.body.heavy,
};

const face = (ref: string) => {
  const [group, weight] = ref.split('.') as ['heading' | 'body', string];
  return (OwlFont[group] as Record<string, string>)[weight];
};

type OwlTypeKey = keyof typeof OwlType;
export type OwlTextStyle = { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number; textTransform?: 'uppercase' };

/** OwlType resolved to font faces, key for key. */
export const owlText = Object.fromEntries(
  Object.entries(OwlType).map(([k, v]) => {
    const t = v as { font: string; size: number; lineHeight: number; letterSpacing?: number; uppercase?: boolean };
    const s: OwlTextStyle = { fontFamily: face(t.font), fontSize: t.size, lineHeight: t.lineHeight };
    if (t.letterSpacing !== undefined) s.letterSpacing = t.letterSpacing;
    if (t.uppercase) s.textTransform = 'uppercase';
    return [k, s];
  }),
) as Record<OwlTypeKey, OwlTextStyle>;

/**
 * The owl scale under the neo scale's variant names (tokens.ts typeScale), so
 * text written against those names renders in Fredoka + Nunito.
 */
export function owlTypeScale() {
  const T = owlText;
  return {
    display: T.screenTitle,
    title: T.cardTitle,
    heading: T.sectionTitle,
    subheading: T.bodyStrong,
    body: T.body,
    bodySm: { fontFamily: OwlFont.body.regular, fontSize: 14, lineHeight: 20 },
    label: { fontFamily: OwlFont.body.heavy, fontSize: 14, lineHeight: 20 },
    caption: T.meta,
    overline: T.overline,
    number: { ...T.bigNumber, fontVariant: ['tabular-nums' as const] },
    bigNumber: { fontFamily: OwlFont.heading.bold, fontSize: 40, lineHeight: 46, fontVariant: ['tabular-nums' as const] },
  } as const;
}
