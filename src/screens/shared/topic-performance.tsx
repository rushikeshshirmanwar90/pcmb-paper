import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, EmptyView, Muted, ProgressBar, SectionTitle, usePalette } from '@/components/kit';
import type { SchoolSubject } from '@/constants/school';
import { MathText } from '@/components/math-text';
import { BRIEF_NOTICE, LEVEL_WORDS, groupTopics, helpEvidence, isMathFormula, notEnoughReason, overallLine, percentLabel, topicLine, weakEvidence } from '@/screens/shared/result-format';
import { practiceChapterHref } from '@/screens/student/practice/practice-place';
import type { BriefView, TopicPerformance, WeakTopic } from '@/services/school-api';
import type { TopicHelp } from '@/services/student-api';

/**
 * Accuracy per topic, grouped by subject, with a bar each. The server rates every topic
 * (strong, average, weak, or "not enough data" when the sample is too small to judge).
 */
export function TopicPerformanceList({ topics, audience }: { topics: TopicPerformance[]; audience: 'batch' | 'student' }) {
  const palette = usePalette();
  if (!topics.length) {
    return (
      <Card>
        <EmptyView icon={{ ios: 'chart.bar', android: 'bar_chart' }} title="No topics yet" text="Topic performance shows once there are answers to look at." />
      </Card>
    );
  }
  return (
    <>
      {groupTopics(topics).map((group) => (
        <View key={group.title} style={styles.group}>
          <Text accessibilityRole="header" style={[styles.subject, { color: palette.mutedForeground }]}>
            {group.title.toUpperCase()}
          </Text>
          <Card>
            {group.topics.map((t) => (
              <View
                key={`${t.chapter}|${t.topic}|${t.label}`}
                accessible
                accessibilityLabel={`${t.label}, ${t.accuracy === null ? 'no answers' : `${percentLabel(t.accuracy)} accuracy`}, ${LEVEL_WORDS[t.level].label}. ${topicLine(t)}`}
                style={styles.topic}
              >
                <View style={styles.top}>
                  <View style={styles.flex}>
                    <Text style={[styles.label, { color: palette.foreground }]} numberOfLines={2}>
                      {t.label}
                    </Text>
                    {t.topic && t.chapter ? (
                      <Text style={[styles.detail, { color: palette.mutedForeground }]} numberOfLines={1}>
                        {t.chapter}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.percent, { color: palette.foreground }]}>{t.accuracy === null ? '–' : percentLabel(t.accuracy)}</Text>
                </View>
                <ProgressBar value={t.accuracy ?? 0} tone={t.level === 'weak' ? 'danger' : t.level === 'strong' ? 'success' : 'primary'} />
                <View style={styles.bottom}>
                  <Text style={[styles.detail, styles.flex, { color: palette.mutedForeground }]}>{topicLine(t)}</Text>
                  <Badge label={LEVEL_WORDS[t.level].label} tone={LEVEL_WORDS[t.level].tone} />
                </View>
              </View>
            ))}
          </Card>
        </View>
      ))}
      {topics.some((t) => t.level === 'not-enough') ? <Muted>{notEnoughReason(audience)}</Muted> : null}
    </>
  );
}

/** Topics rated weak, each with the numbers behind it and a plain recommendation. */
export function WeakTopicsSection({ weak, audience }: { weak: WeakTopic[]; audience: 'batch' | 'student' }) {
  const palette = usePalette();
  return (
    <>
      <SectionTitle title="Areas needing improvement" />
      {weak.length ? (
        weak.map((t) => (
          <Card key={`${t.chapter}|${t.topic}`}>
            <View style={styles.top}>
              <Text style={[styles.label, styles.flex, { color: palette.foreground }]}>{t.label}</Text>
              <Badge label="NEEDS WORK" tone="danger" />
            </View>
            {t.topic && t.chapter ? <Text style={[styles.detail, { color: palette.mutedForeground }]}>{t.chapter}</Text> : null}
            <Text style={[styles.evidence, { color: palette.dangerInk }]}>{weakEvidence(t)}</Text>
            <Text style={[styles.recommendation, { color: palette.foreground }]}>
              <Text style={styles.bold}>Recommendation: </Text>
              {t.recommendation}
            </Text>
            {t.brief ? <BriefBlock brief={t.brief} /> : null}
          </Card>
        ))
      ) : (
        <Muted>No topic is weak on the evidence so far. {notEnoughReason(audience)}</Muted>
      )}
    </>
  );
}

/**
 * A student's way back into each weak topic of a test, and into the topics they skipped entirely:
 * the questions they missed (opened in the review below), practice on the topic, and its explanation
 * in AI Learning. Built from the test's own data; nothing here asks a model.
 */
export function TopicHelpSection({ help, onReview, onReport }: { help: { weak: TopicHelp[]; skipped: TopicHelp[] }; onReview: (topic: TopicHelp) => void; onReport?: (briefId: string) => Promise<unknown> }) {
  return (
    <>
      <SectionTitle title="Areas needing improvement" />
      {help.weak.length ? help.weak.map((t) => <HelpCard key={`w|${t.chapter}|${t.topic}`} t={t} kind="weak" onReview={onReview} onReport={onReport} />) : <Muted>No topic is weak on the evidence so far. {notEnoughReason('student')}</Muted>}
      {help.skipped.length ? (
        <>
          <SectionTitle title="Topics you skipped" />
          <Muted>You left every question of these unanswered, so they have no rating yet.</Muted>
          {help.skipped.map((t) => <HelpCard key={`s|${t.chapter}|${t.topic}`} t={t} kind="skipped" onReview={onReview} onReport={onReport} />)}
        </>
      ) : null}
    </>
  );
}

function HelpCard({ t, kind, onReview, onReport }: { t: TopicHelp; kind: 'weak' | 'skipped'; onReview: (topic: TopicHelp) => void; onReport?: (briefId: string) => Promise<unknown> }) {
  const palette = usePalette();
  const missed = t.wrong.length + t.skipped.length;
  return (
    <Card>
      <View style={styles.top}>
        <Text style={[styles.label, styles.flex, { color: palette.foreground }]}>{t.label}</Text>
        <Badge label={kind === 'weak' ? 'NEEDS WORK' : 'SKIPPED'} tone={kind === 'weak' ? 'danger' : 'neutral'} />
      </View>
      {t.topic && t.chapter ? <Text style={[styles.detail, { color: palette.mutedForeground }]}>{t.chapter}</Text> : null}
      <Text style={[styles.evidence, { color: kind === 'weak' ? palette.dangerInk : palette.foreground }]}>{helpEvidence(t)}</Text>
      <Text style={[styles.detail, { color: palette.mutedForeground }]}>{overallLine(t)}</Text>
      {t.brief ? <BriefBlock brief={t.brief} onReport={onReport} /> : null}
      <View style={styles.actions}>
        {missed ? <Button size="sm" variant="tonal" label={`Review ${missed} question${missed === 1 ? '' : 's'}`} icon={{ ios: 'arrow.uturn.backward', android: 'history' }} onPress={() => onReview(t)} /> : null}
        <Button
          size="sm"
          variant="ghost"
          label="Practise this topic"
          icon={{ ios: 'pencil', android: 'edit_note' }}
          onPress={() => router.push(practiceChapterHref({ subject: t.subject as SchoolSubject, chapter: t.chapter, standard: t.standard || null, topic: t.topic || null }))}
        />
        {t.topic && t.standard ? (
          <Button
            size="sm"
            variant="ghost"
            label="Revise the basics"
            icon={{ ios: 'book', android: 'menu_book' }}
            onPress={() => router.push({ pathname: '/ai-learning/topic', params: { subject: t.subject, standard: t.standard, chapter: t.chapter, topic: t.topic } })}
          />
        ) : null}
      </View>
    </Card>
  );
}

/**
 * A topic's AI brief: what its questions tested, the formulas they use and the traps they set; or that it
 * is on its way. Teachers also see whether they hid it and how many students reported it; with onReport,
 * a student can say it is wrong or unclear.
 */
export function BriefBlock({ brief, onReport }: { brief: BriefView; onReport?: (briefId: string) => Promise<unknown> }) {
  const palette = usePalette();
  const [report, setReport] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  if (brief.status === 'pending') return <Text style={[styles.detail, { color: palette.mutedForeground }]}>Topic notes are being prepared. Check back later.</Text>;
  const send = async () => {
    setReport('sending');
    try {
      await onReport?.(brief.id);
      setReport('sent');
    } catch {
      setReport('failed');
    }
  };
  const heading = (title: string) => <Text style={[styles.briefHeading, { color: palette.mutedForeground }]}>{title.toUpperCase()}</Text>;
  const bullets = (items: string[]) =>
    items.map((item) => (
      <Text key={item} style={[styles.bullet, { color: palette.foreground }]}>
        {'•  '}
        {item}
      </Text>
    ));
  return (
    <View style={[styles.brief, { borderColor: palette.border }]}>
      {brief.hidden || brief.reports ? (
        <View style={styles.badges}>
          {brief.hidden ? <Badge label="HIDDEN FROM STUDENTS" tone="neutral" /> : null}
          {brief.reports ? <Badge label={`REPORTED BY ${brief.reports}`} tone="warning" /> : null}
        </View>
      ) : null}
      {heading('What these questions tested')}
      {bullets(brief.concepts)}
      {brief.formulas.length ? heading('Formulas used') : null}
      {brief.formulas.map((f) => (
        <View key={f.latex} style={styles.formula}>
          {isMathFormula(f.latex) ? <MathText text={`$${f.latex}$`} fontSize={15} color={palette.foreground} /> : <Text style={[styles.bullet, { color: palette.foreground }]}>{f.latex}</Text>}
          <Text style={[styles.detail, { color: palette.mutedForeground }]}>{f.meaning}</Text>
        </View>
      ))}
      {brief.traps.length ? heading('Common traps') : null}
      {bullets(brief.traps)}
      <Text style={[styles.notice, { color: palette.mutedForeground }]}>{BRIEF_NOTICE}</Text>
      {onReport ? (
        report === 'sent' ? (
          <Text style={[styles.detail, { color: palette.mutedForeground }]}>Thanks. Your teacher will see that this note needs checking.</Text>
        ) : (
          <>
            <Button size="sm" variant="ghost" label="Report a problem" icon={{ ios: 'flag', android: 'flag' }} loading={report === 'sending'} disabled={report === 'sending'} onPress={() => void send()} />
            {report === 'failed' ? <Text style={[styles.detail, { color: palette.dangerInk }]}>Couldn’t send the report. Try again.</Text> : null}
          </>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  brief: { gap: 4, marginTop: 6, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  briefHeading: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginTop: 4 },
  bullet: { fontSize: 14, lineHeight: 20 },
  formula: { gap: 2 },
  notice: { fontSize: 11, lineHeight: 15, fontStyle: 'italic', marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  flex: { flex: 1, minWidth: 0 },
  group: { gap: 6 },
  subject: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginTop: 4 },
  topic: { gap: 6, paddingVertical: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 15, fontWeight: '700' },
  detail: { fontSize: 12, lineHeight: 17 },
  percent: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  evidence: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  recommendation: { fontSize: 14, lineHeight: 20 },
  bold: { fontWeight: '800' },
});
