import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Icon, usePalette, type IconName } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { hasLatex } from '@/shared/latex';
import { face } from '@/design/type';
import type { Explanation, ExplanationBlock, ExplanationSection, ExplanationSectionKind } from './api';

type Palette = ReturnType<typeof usePalette>;
type Tone = 'plain' | 'primary' | 'success' | 'warning' | 'violet';

// Each kind of section has its own icon; the ones a student should stop at are coloured callouts.
const LOOK: Record<ExplanationSectionKind, { icon: IconName; tone: Tone }> = {
  summary: { icon: { ios: 'text.quote', android: 'format_quote' }, tone: 'plain' },
  idea: { icon: { ios: 'lightbulb', android: 'lightbulb' }, tone: 'plain' },
  example: { icon: { ios: 'globe', android: 'public' }, tone: 'plain' },
  formula: { icon: { ios: 'function', android: 'functions' }, tone: 'plain' },
  points: { icon: { ios: 'list.bullet', android: 'format_list_bulleted' }, tone: 'plain' },
  terms: { icon: { ios: 'book', android: 'menu_book' }, tone: 'plain' },
  steps: { icon: { ios: 'list.number', android: 'format_list_numbered' }, tone: 'plain' },
  problem: { icon: { ios: 'questionmark.circle', android: 'help' }, tone: 'plain' },
  given: { icon: { ios: 'list.bullet.rectangle', android: 'list_alt' }, tone: 'plain' },
  answer: { icon: { ios: 'checkmark.seal', android: 'verified' }, tone: 'success' },
  mistakes: { icon: { ios: 'exclamationmark.triangle', android: 'warning' }, tone: 'warning' },
  tip: { icon: { ios: 'graduationcap', android: 'school' }, tone: 'violet' },
  remember: { icon: { ios: 'star', android: 'star' }, tone: 'primary' },
  other: { icon: { ios: 'sparkles', android: 'auto_awesome' }, tone: 'plain' },
};

function toneColors(p: Palette, tone: Tone) {
  switch (tone) {
    case 'success': return { soft: p.successSoft, border: p.successBorder, ink: p.successInk, accent: p.success };
    case 'warning': return { soft: p.warningSoft, border: p.warningBorder, ink: p.warningInk, accent: p.warning };
    case 'violet': return { soft: p.violetSoft, border: p.violetBorder, ink: p.foreground, accent: p.violet };
    case 'primary': return { soft: p.primarySoft, border: p.primaryBorder, ink: p.primaryInk, accent: p.primary };
    default: return { soft: p.primarySoft, border: p.border, ink: p.foreground, accent: p.primary };
  }
}

/**
 * An AI explanation laid out for reading: each part under its own heading, points as bullets,
 * working as numbered steps, equations (and \ce chemistry) on their own, and the parts to stop
 * at (answer, common mistakes, exam tip, remember) as coloured callouts. An explanation from an
 * older server, with text only, is shown as before.
 */
export function ExplanationView({ explanation }: { explanation: Explanation }) {
  const palette = usePalette();
  const sections = explanation.sections?.filter((s) => s.blocks.length);
  if (!sections?.length) return <MathText text={explanation.text} fontSize={15} color={palette.foreground} />;
  return (
    <View style={styles.sections}>
      {sections.map((s, i) => <SectionView key={`${i}:${s.title}`} section={s} />)}
    </View>
  );
}

function SectionView({ section }: { section: ExplanationSection }) {
  const palette = usePalette();
  const look = LOOK[section.kind] ?? LOOK.other;
  const colors = toneColors(palette, look.tone);
  const callout = look.tone !== 'plain';
  const lead = section.kind === 'summary';
  return (
    <View style={[styles.section, callout && [styles.callout, { backgroundColor: colors.soft, borderColor: colors.border }]]}>
      {section.title ? (
        <View style={styles.heading}>
          <View style={[styles.badge, { backgroundColor: callout ? palette.card : colors.soft }]}>
            <Icon name={look.icon} size={15} color={colors.accent} />
          </View>
          <Text accessibilityRole="header" style={[styles.headingText, { color: callout ? colors.ink : palette.foreground }]}>{section.title}</Text>
        </View>
      ) : null}
      {section.blocks.map((b, i) => <BlockView key={i} block={b} lead={lead} ink={callout ? colors.ink : palette.foreground} accent={colors.accent} />)}
    </View>
  );
}

function BlockView({ block, lead, ink, accent }: { block: ExplanationBlock; lead: boolean; ink: string; accent: string }) {
  const palette = usePalette();
  if (block.type === 'text') return <MathText text={block.text} fontSize={lead ? 17 : 15} color={ink} />;
  if (block.type === 'formula') {
    return (
      <View style={[styles.formula, { backgroundColor: palette.muted, borderColor: palette.border }]}>
        <MathText text={`$$${block.tex}$$`} fontSize={17} color={palette.foreground} />
      </View>
    );
  }
  if (block.type === 'steps') {
    return (
      <View style={styles.list}>
        {block.items.map((item, i) => (
          <View key={i} style={styles.row}>
            <View style={[styles.stepNumber, { backgroundColor: accent }]}>
              <Text style={[styles.stepNumberText, { color: palette.onPrimary }]}>{i + 1}</Text>
            </View>
            <View style={styles.flex}><MathText text={item} fontSize={15} color={ink} /></View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.list}>
      {block.items.map((item, i) => (
        <View key={i} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: accent }]} />
          <View style={[styles.flex, styles.item]}>
            {item.label ? <Label text={item.label} color={ink} /> : null}
            <MathText text={item.text} fontSize={15} color={ink} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A bullet's term or symbol: bold words, or the symbol drawn as maths. */
function Label({ text, color }: { text: string; color: string }) {
  if (hasLatex(text)) return <MathText text={text} fontSize={15} color={color} />;
  return <Text style={[styles.label, { color }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  sections: { gap: 18 },
  section: { gap: 10 },
  callout: { borderWidth: 1, borderRadius: 14, padding: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1, fontSize: 16, lineHeight: 22, fontFamily: face.bold },
  formula: { borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center' },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  item: { gap: 2 },
  // Centred on the first line of 15px text (line height about 22).
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 8 },
  stepNumber: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 0 },
  stepNumberText: { fontSize: 12, lineHeight: 16, fontFamily: face.bold },
  label: { fontSize: 15, lineHeight: 21, fontFamily: face.bold },
});
