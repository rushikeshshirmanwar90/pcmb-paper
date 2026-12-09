import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
 * working as numbered steps, equations (and \ce chemistry) on their own, key words in bold, and
 * the parts to stop at (answer, common mistakes, exam tip, remember) as coloured callouts. An
 * explanation from an older server, with text only, is shown as before.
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

/** Body text: words, maths and the explanation's **key words** in bold. */
function Body({ text, ink, size = 15 }: { text: string; ink: string; size?: number }) {
  return <MathText text={text} fontSize={size} color={ink} emphasis />;
}

function BlockView({ block, lead, ink, accent }: { block: ExplanationBlock; lead: boolean; ink: string; accent: string }) {
  const palette = usePalette();
  if (block.type === 'text') return <Body text={block.text} ink={ink} size={lead ? 17 : 15} />;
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
            <View style={styles.flex}><Body text={item} ink={ink} /></View>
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
            <Body text={item.text} ink={ink} />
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

/**
 * A one-line row that opens to show more, for what a student may want but needn't read every time
 * (where the topic is in the book, how the explanation was made). Closed until tapped.
 */
export function Disclosure({ icon, title, subtle = false, children }: { icon: IconName; title: string; subtle?: boolean; children: React.ReactNode }) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const ink = subtle ? palette.mutedForeground : palette.foreground;
  return (
    <View style={[styles.disclosure, !subtle && { backgroundColor: palette.muted, borderColor: palette.border, borderWidth: 1 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        accessibilityHint={open ? 'Hides the details' : 'Shows the details'}
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => [styles.disclosureRow, subtle && styles.disclosureSubtle, pressed && styles.pressed]}
      >
        <Icon name={icon} size={subtle ? 14 : 16} color={palette.mutedForeground} />
        <Text style={[subtle ? styles.disclosureSmall : styles.disclosureTitle, { color: ink }]}>{title}</Text>
        <Icon name={open ? { ios: 'chevron.up', android: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more' }} size={16} color={palette.mutedForeground} />
      </Pressable>
      {open ? <View style={[styles.disclosureBody, subtle && styles.disclosureBodySubtle]}>{children}</View> : null}
    </View>
  );
}

/**
 * How the explanation was made, kept out of the way while reading: one small line, the full
 * notice (and the textbook section it is based on) only when the student taps it.
 */
export function ExplanationNotice({ explanation }: { explanation: Explanation }) {
  const palette = usePalette();
  const source = explanation.source;
  return (
    <Disclosure subtle icon={{ ios: 'info.circle', android: 'info' }} title={explanation.grounded === false ? 'General AI explanation · may have mistakes' : 'AI explanation · may have mistakes'}>
      <Text style={[styles.note, { color: palette.mutedForeground }]}>{explanation.notice}</Text>
      {source ? (
        <Text style={[styles.note, { color: palette.mutedForeground }]}>
          {`Based on: Class ${source.standard} ${source.subject} · ${source.chapter} · ${source.topicNumber} ${source.topic}${source.subtopic ? ` · ${source.subtopic}` : ''}`}
        </Text>
      ) : null}
    </Disclosure>
  );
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
  disclosure: { borderRadius: 12 },
  // At least 44pt tall, so it is easy to tap.
  disclosureRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12 },
  disclosureSubtle: { minHeight: 36, paddingHorizontal: 0 },
  disclosureTitle: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: face.semibold },
  disclosureSmall: { flex: 1, fontSize: 12.5, lineHeight: 18 },
  disclosureBody: { gap: 4, paddingHorizontal: 12, paddingBottom: 12 },
  disclosureBodySubtle: { paddingHorizontal: 0, paddingBottom: 4, paddingLeft: 22 },
  note: { fontSize: 12.5, lineHeight: 18 },
  pressed: { opacity: 0.6 },
});
