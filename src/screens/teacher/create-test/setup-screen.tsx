import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button, Card, DetailRow, ErrorText, ErrorView, Field, Icon, Muted, Notice, SectionTitle, Segmented, SkeletonCards, useLoad, usePalette } from '@/components/kit';
import { MultiSelectDropdown } from '@/components/multi-select-dropdown';
import { useCacheKeys } from '@/hooks/use-cache-keys';
import { bumpDataVersion } from '@/context/data-version';
import { FlowPage } from '@/screens/teacher/create-test/flow-page';
import { useLeaveCreateTest, useTestDraft } from '@/screens/teacher/create-test/draft';
import { deriveScope, isDerived, printedClass, uniqueLabels } from '@/screens/teacher/create-test/scope';
import { DateField } from '@/screens/teacher/date-field';
import { durationProblem, marksProblem, maxMarks, scheduleProblem, suggestClosing, timeOf, withDay, withTime } from '@/screens/teacher/test-schedule';
import { TimeField } from '@/screens/tuition/time-field';
import { selectionProblem } from '@/screens/teacher/question-selection/model';
import { dateTimeLabel, schoolApi, type TestSummary } from '@/services/school-api';
import { dayKey } from '@/screens/teacher/make-pdf/exam-settings';
import { deriveSubjects, subjectHeader } from '@/screens/teacher/make-pdf/pdf-subjects';
import { createPdfsFor, PdfRequestError } from '@/services/question-pdf';
import { DEFAULT_PAPER_STYLE } from '@/shared/paper-style';
import { openPdf, pdfContentLabel, printPdf, sharePdf, type SavedPdf } from '@/services/pdf-library';
import type { Question } from '@/types/pcmb';

const MINUTE = 60 * 1000;
/** A new schedule's closing time until one is picked: an hour after opening. */
const DEFAULT_WINDOW_MINUTES = 60;
/** The longest time limit the server accepts for one attempt. */
const MAX_TIME_LIMIT = 600;

/** "1 h 30 min", "45 min", "2 h". */
function minutesLabel(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}

/** Create Test, page 2 of 2: when the test opens and how it is marked. A
 *  scheduled test runs from its opening to its closing time, with no separate
 *  time limit; a test opened now asks for one. Every student of the selected batches can take it: there is no
 *  student restriction or access approval to set up. After the test is saved a PDF (questions + answer key) is
 *  generated automatically and shown inline so the teacher can open, share or
 *  print it right away. */
export function SetupScreen() {
  const router = useRouter();
  const palette = usePalette();
  const { draft, update, markSaved } = useTestDraft();
  const leave = useLeaveCreateTest();
  const { testBatches: batchesKey } = useCacheKeys();
  const batches = useLoad(() => schoolApi.testBatches(), [batchesKey], { cacheKey: batchesKey });
  const derivation = deriveScope((batches.data ?? []).filter((b) => draft.batchIds.includes(b.id)));
  const derived = isDerived(derivation) ? derivation : null;
  const subjects = draft.selections.map(s => s.subject);
  const subject = subjects.join(', ');
  const ready = draft.fromPdfId
    ? !!derived && draft.questions.length > 0
    : !!derived && subjects.every(s => derived.subjects.includes(s)) && !selectionProblem(draft.selections);
  const all = batches.data ?? [];
  const labels = uniqueLabels(all);

  // Only to show how many students can take it; creating the test never waits for it.
  const audienceKey = draft.batchIds.slice().sort().join(',');
  const audience = useLoad(() => schoolApi.testAudience(draft.batchIds, subjects[0], subjects), [audienceKey, subject], { enabled: ready });
  const batchNames = (batches.data ?? []).filter((b) => draft.batchIds.includes(b.id)).map((b) => b.name).join(', ');

  const mode = draft.startMode ?? 'later';
  const opens = withTime(draft.date, draft.start);
  // Until a closing time is picked, a scheduled test closes an hour after it opens.
  const closes = draft.end ? withTime(draft.date, draft.end) : new Date(opens.getTime() + DEFAULT_WINDOW_MINUTES * MINUTE);
  // A scheduled test has no separate time limit: the time between opening and closing is
  // the time students get (the server allows at most 600 minutes per attempt).
  const windowMinutes = Math.max(0, Math.round((closes.getTime() - opens.getTime()) / MINUTE));
  const duration = mode === 'later' ? Math.min(windowMinutes, MAX_TIME_LIMIT) : Number(draft.minutes) || 0;
  const timing = () => mode === 'now'
    ? { startNow: true, closesAt: suggestClosing(new Date(), duration).toISOString() }
    : { startNow: false, opensAt: opens.toISOString(), closesAt: closes.toISOString() };
  const marksPer = Number(draft.correct) || 0;
  const negative = Number(draft.wrong) || 0;

  // Opening now needs a typed time limit; a schedule only needs closing after opening.
  const timingProblem = () =>
    marksProblem(draft.correct, draft.wrong) ??
    (mode === 'now'
      ? durationProblem(draft.minutes)
      : scheduleProblem({ mode, opensAt: opens, closesAt: closes, durationMinutes: 0 }));

  const problem = () =>
    (!ready
      ? draft.fromPdfId
        ? draft.batchIds.length === 0
          ? 'Choose a batch.'
          : !derived
          ? 'The selected batches are not compatible.'
          : 'Could not prepare the test from this PDF.'
        : 'Finish subject selections on page 1.'
      : null) ??
    timingProblem();

  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [saved, setSaved] = useState<TestSummary | null>(null);

  // PDF generated automatically once the test is saved.
  const [makingPdf, setMakingPdf] = useState(false);
  const [pdfDone, setPdfDone] = useState<{ pdfs: SavedPdf[]; questions: Question[] } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const create = async () => {
    if (inFlight.current) return;
    setTried(true);
    const issue = problem();
    if (issue || !derived) return setError(issue);
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const test = await schoolApi.createTest({
        requestId: draft.requestId,
        batchId: draft.batchIds[0],
        batchIds: draft.batchIds,
        // Open to every student of the selected batches: nobody left out, no approval needed.
        audienceMode: 'all',
        excludedStudentIds: [],
        title: draft.title.trim(),
        subject,
        subjects,
        subjectTargets: draft.selections.map(s => ({ subject: s.subject, count: s.questions.length })),
        standard: derived.standard,
        questions: draft.questions,
        durationMinutes: duration,
        marksPerQuestion: marksPer,
        negativeMarks: negative,
        ...timing(),
      });
      markSaved();
      bumpDataVersion();
      setSaved(test);

      // Auto-generate the PDF (questions + answer key) right after the test is saved.
      // A PDF failure never undoes the test — the teacher still has it.
      setMakingPdf(true);
      setPdfDone(null);
      setPdfError(null);
      try {
        const pdfs = await createPdfsFor(
          {
            title: draft.title.trim(),
            questions: draft.questions,
            marksPerQuestion: marksPer,
            standard: printedClass(derived.standard),
            subject: subjectHeader(deriveSubjects(draft.questions)),
            paper: { paperSet: '1', date: dayKey(new Date()), style: DEFAULT_PAPER_STYLE },
          },
          'answers'
        );
        setPdfDone({ pdfs, questions: draft.questions });
      } catch (pdfErr) {
        setPdfError(
          pdfErr instanceof PdfRequestError
            ? pdfErr.message
            : 'The test was created, but its PDF could not be made. You can make one from Papers.'
        );
      } finally {
        setMakingPdf(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the test. Try again.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  // ── Done screen ──────────────────────────────────────────────────────────
  if (saved) {
    const open = (id?: string) => {
      router.dismissAll();
      if (id) router.push({ pathname: '/test/[testId]', params: { testId: id } } as Href);
    };
    return (
      <FlowPage
        title="Test created"
        subtitle={saved.status === 'scheduled' ? 'Scheduled' : 'Open now'}
        onBack={() => open()}
        footer={
          <View style={styles.row}>
            <Button label="Back to tests" variant="secondary" onPress={() => open()} style={styles.flex} />
            <Button label="View test" onPress={() => open(saved.id)} style={styles.flex} />
          </View>
        }
      >
        {/* Test confirmation */}
        <View style={styles.doneHead} accessibilityLiveRegion="polite">
          <View style={[styles.doneIcon, { backgroundColor: palette.successSoft }]}>
            <Icon name={{ ios: 'checkmark', android: 'check' }} color={palette.successInk} size={30} />
          </View>
          <Text accessibilityRole="header" style={[styles.doneTitle, { color: palette.foreground }]}>
            {saved.status === 'scheduled' ? 'Your test is scheduled' : 'Your test is open'}
          </Text>
          <Text style={[styles.doneText, { color: palette.mutedForeground }]}>
            {saved.status === 'scheduled'
              ? `Students can start it from ${dateTimeLabel(saved.opensAt)}.`
              : 'Students can start it now. You can follow them from the test.'}
          </Text>
        </View>

        <Card>
          <DetailRow label="Title" value={saved.title} />
          <DetailRow label="Batch" value={(saved.batches ?? [saved.batch]).map((b) => b.name).join(', ')} />
          <DetailRow label="Subject" value={saved.subject} />
          <DetailRow label="Questions" value={String(saved.questionCount)} />
          <DetailRow label="Marks" value={String(saved.maxScore)} />
          <DetailRow label="Open" value={`${dateTimeLabel(saved.opensAt)} → ${dateTimeLabel(saved.closesAt)}`} />
        </Card>

        {/* Auto-generated PDF section */}
        {makingPdf ? (
          <Card style={styles.pdfMakingCard}>
            <ActivityIndicator color={palette.primary} />
            <Text accessibilityLiveRegion="polite" style={[styles.pdfMakingText, { color: palette.mutedForeground }]}>
              Making the question paper PDF…
            </Text>
          </Card>
        ) : pdfDone ? (
          <AutoPdfCard pdfs={pdfDone.pdfs} questions={pdfDone.questions} />
        ) : pdfError ? (
          <Notice tone="warning" text={pdfError} live />
        ) : null}
      </FlowPage>
    );
  }

  // ── Setup form ───────────────────────────────────────────────────────────
  const marksError = tried ? marksProblem(draft.correct, draft.wrong) : null;
  const durationError = tried && mode === 'now' ? durationProblem(draft.minutes) : null;
  const scheduleError =
    tried && mode === 'later' && !marksError
      ? scheduleProblem({ mode, opensAt: opens, closesAt: closes, durationMinutes: 0 })
      : null;

  return (
    <FlowPage
      title="New test"
      subtitle={draft.fromPdfId ? 'Batch and schedule' : 'Step 2 of 2 · When and marking'}
      onBack={() => router.back()}
      onClose={leave}
      error={error}
      footer={
        <View style={styles.row}>
          <Button label="Back" variant="secondary" onPress={() => router.back()} disabled={submitting} style={styles.flex} />
          <Button
            label={mode === 'now' ? 'Publish test' : 'Schedule test'}
            onPress={() => void create()}
            loading={submitting}
            style={styles.flex2}
          />
        </View>
      }
    >
      {!batches.data && batches.loading ? (
        <SkeletonCards count={2} lines={2} label="Loading test details" />
      ) : !batches.data && batches.error ? (
        <ErrorView message={batches.error} onRetry={batches.reload} />
      ) : !ready && !draft.fromPdfId ? (
        <Notice tone="warning" title="Finish step 1 first" text="Go back and choose batches, subjects and questions for each subject." />
      ) : (
        <>
          {/* ── PDF pre-fill notice ── */}
          {draft.fromPdfId ? (
            <>
              <Notice
                tone="info"
                title={`"${draft.title}" · ${draft.questions.length} question${draft.questions.length === 1 ? '' : 's'}`}
                text="Title and questions are pre-filled from your saved paper."
              />

              {/* ── Batch picker (shown only for PDF path) ── */}
              <SectionTitle title="Batch" />
              {!batches.data && batches.loading ? (
                <SkeletonCards count={1} lines={1} label="Loading batches" />
              ) : !batches.data && batches.error ? (
                <ErrorView message={batches.error} onRetry={batches.reload} />
              ) : all.length === 0 ? (
                <Notice tone="warning" title="No batches yet" text="Your tuition has no batches, so a test can't be set yet." />
              ) : (
                <MultiSelectDropdown
                  label="Batches"
                  options={labels.map((l) => l.label)}
                  selected={labels.filter((l) => draft.batchIds.includes(l.id)).map((l) => l.label)}
                  onSelect={(picked) => {
                    const ids = labels.filter((l) => picked.includes(l.label)).map((l) => l.id);
                    update({ batchIds: ids });
                  }}
                  placeholder="Choose batches"
                  selectedLabel={(n) => `${n} batch${n === 1 ? '' : 'es'}`}
                  applyOnDone
                  searchable
                  showSelectedChips
                  icon={{ ios: 'person.3', android: 'groups', web: 'groups' }}
                />
              )}
              {derivation && !derived && 'error' in derivation ? (
                <Notice tone="warning" text={(derivation as { error: string }).error} live />
              ) : null}
            </>
          ) : null}

          {/* ── Audience summary (only when batches are chosen) ── */}
          {(!draft.fromPdfId || derived) ? (
            <>
              {!draft.fromPdfId ? <SectionTitle title="Who can take it" /> : null}
              <Card style={styles.audienceCard}>
                <View style={[styles.audienceIcon, { backgroundColor: palette.successSoft }]}>
                  <Icon name={{ ios: 'person.3.fill', android: 'groups' }} color={palette.successInk} size={20} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.audienceTitle, { color: palette.foreground }]}>All students of the selected batches</Text>
                  <Text style={[styles.audienceText, { color: palette.mutedForeground }]}>
                    {batchNames ? `${batchNames}. ` : ''}No restrictions: every enrolled student can start the test without asking for access.
                  </Text>
                  {audience.data ? (
                    <Text style={[styles.audienceText, { color: palette.mutedForeground }]}>
                      {audience.data.students.length} student{audience.data.students.length === 1 ? '' : 's'} can take it
                    </Text>
                  ) : null}
                </View>
              </Card>
            </>
          ) : null}

          {/* ── Timing ── */}
          <SectionTitle title="When" />
          <Segmented
            label="When it opens"
            options={[{ value: 'now', label: 'Open now' }, { value: 'later', label: 'Schedule' }]}
            value={mode}
            onChange={(startMode) => { update({ startMode }); setError(null); }}
          />
          {mode === 'later' ? (
            <>
              <DateField label="Date" value={draft.date} minimumDate={new Date()} onChange={(day) => update({ date: withDay(draft.date, day) })} />
              <View style={styles.row}>
                <View style={styles.flex}><TimeField label="Opens at" value={draft.start} onChange={(start) => update({ start })} /></View>
                <View style={styles.flex}><TimeField label="Closes at" value={timeOf(closes)} onChange={(end) => update({ end })} /></View>
              </View>
              {scheduleError ? (
                <Notice tone="danger" text={scheduleError} live />
              ) : windowMinutes > 0 ? (
                <Muted>
                  Open for {minutesLabel(windowMinutes)}. Students can take it between these times, and every attempt ends at the closing time
                  {windowMinutes > MAX_TIME_LIMIT ? ` (or after ${minutesLabel(MAX_TIME_LIMIT)}, the longest one attempt can run)` : ''}.
                </Muted>
              ) : null}
            </>
          ) : (
            <>
              <Muted>Opens as soon as you publish it. It closes after the time limit plus an hour.</Muted>
              <Field
                label="Time limit (minutes)"
                value={draft.minutes}
                onChangeText={(v) => update({ minutes: v.replace(/\D/g, '') })}
                keyboardType="number-pad"
                maxLength={3}
                hint="Starts when a student opens the test."
                error={durationError}
              />
            </>
          )}

          {/* ── Marks ── */}
          <SectionTitle title="Marks" />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field label="Right answer (+)" value={draft.correct} onChangeText={(v) => update({ correct: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" maxLength={5} error={marksError} />
            </View>
            <View style={styles.flex}>
              <Field label="Wrong answer (−)" value={draft.wrong} onChangeText={(v) => update({ wrong: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" maxLength={5} />
            </View>
          </View>
          <DetailRow label="Maximum marks" value={`${draft.questions.length} × ${marksPer} = ${maxMarks(draft.questions.length, marksPer)}`} />
        </>
      )}
    </FlowPage>
  );
}

// ── Auto-generated PDF card ───────────────────────────────────────────────────

/** The PDF(s) automatically made alongside the test: open, share or print right away. */
function AutoPdfCard({ pdfs, questions }: { pdfs: SavedPdf[]; questions: Question[] }) {
  const palette = usePalette();
  const lone = pdfs.length === 1;
  const [actionError, setActionError] = useState<string | null>(null);

  const run = async (action: (pdf: SavedPdf) => Promise<void>, pdf: SavedPdf) => {
    setActionError(null);
    try {
      await action(pdf);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  };

  return (
    <Card>
      {/* Header row */}
      <View style={styles.pdfHeader}>
        <View style={[styles.pdfIconWrap, { backgroundColor: palette.primarySoft }]}>
          <Icon name={{ ios: 'doc.richtext.fill', android: 'picture_as_pdf' }} color={palette.primary} size={22} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.pdfTitle, { color: palette.foreground }]}>
            {lone ? 'Question paper PDF' : 'Question paper PDFs'}
          </Text>
          <Text style={[styles.pdfSub, { color: palette.mutedForeground }]}>
            {`${questions.length} question${questions.length === 1 ? '' : 's'} · saved in Papers`}
          </Text>
        </View>
      </View>

      {/* One row per PDF (lone = one, separate = two) */}
      {pdfs.map((pdf) => (
        <View key={pdf.id} style={[styles.pdfFile, { borderTopColor: palette.border }]}>
          {!lone && (
            <Text style={[styles.pdfFileName, { color: palette.foreground }]} numberOfLines={1}>
              {pdf.name}
              <Text style={{ color: palette.mutedForeground }}> · {pdfContentLabel(pdf)}</Text>
            </Text>
          )}
          <View style={styles.pdfActions}>
            <Button
              style={styles.flex}
              label="Open"
              variant="primary"
              icon={{ ios: 'eye', android: 'visibility' }}
              accessibilityLabel={`Open ${pdf.name}`}
              onPress={() => run(openPdf, pdf)}
            />
            <Button
              style={styles.flex}
              label="Share"
              variant="secondary"
              icon={{ ios: 'square.and.arrow.up', android: 'share' }}
              accessibilityLabel={`Share ${pdf.name}`}
              onPress={() => run(sharePdf, pdf)}
            />
            <Button
              style={styles.flex}
              label="Print"
              variant="secondary"
              icon={{ ios: 'printer', android: 'print' }}
              accessibilityLabel={`Print ${pdf.name}`}
              onPress={() => run(printPdf, pdf)}
            />
          </View>
        </View>
      ))}

      <ErrorText message={actionError} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flex2: { flex: 2 },
  row: { flexDirection: 'row', gap: 10 },

  // Done screen
  doneHead: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  doneIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  doneText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },

  // Who can take it
  audienceCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  audienceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  audienceTitle: { fontSize: 15, fontWeight: '700' },
  audienceText: { fontSize: 13, lineHeight: 19, marginTop: 2 },

  // PDF making spinner
  pdfMakingCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  pdfMakingText: { flex: 1, fontSize: 13, lineHeight: 18 },

  // Auto PDF card
  pdfHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  pdfIconWrap: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pdfTitle: { fontSize: 15, fontWeight: '700' },
  pdfSub: { fontSize: 13, marginTop: 1 },
  pdfFile: { paddingTop: 12, marginTop: 4, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  pdfFileName: { fontSize: 13, fontWeight: '600' },
  pdfActions: { flexDirection: 'row', gap: 8 },
});
