import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardSafeView } from '@/components/keyboard-safe-view';
import { SmartPdfScreen } from '@/components/smart-pdf-screen';
import { PdfGeneratingAnimation } from '@/components/pdf-generating-animation';
import { Button, Card, Chips, DetailRow, ErrorText, Field, FormSheet, Icon, Muted, Notice, SectionTitle, usePalette, type IconName } from '@/components/kit';
import { useSignedInUser } from '@/context/auth-context';
import { DateField } from '@/screens/teacher/date-field';
import { dayKey } from '@/screens/teacher/make-pdf/exam-settings';
import { loadPaperStyle } from '@/services/paper-style-prefs';
import { openPdf, pdfContentLabel, printPdf, sharePdf, type SavedPdf } from '@/services/pdf-library';
import { loadPdfWatermark, savePdfWatermark } from '@/services/pdf-watermark-prefs';
import { PdfRequestError, type PdfStage } from '@/services/question-pdf';
import { createPaperPdfs, paperSubject, TEST_PDF_CHOICES, type PaperSource, type TestPdfChoice } from '@/services/test-pdf';
import { DEFAULT_PAPER_STYLE, type PaperStyle } from '@/shared/paper-style';
import { cleanWatermark, MAX_WATERMARK } from '@/shared/watermark';
import type { Question } from '@/types/pcmb';

// The sheets the Test Room card menu and Create Test share: a bottom action
// sheet, the exam paper PDF form, the Smart PDF slides screen, and the list
// of PDFs just made with Open, Share and Print.

// ─── Action sheet ──────────────────────────────────────────────────────────

export type ActionRow = {
  key: string;
  label: string;
  hint: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  /** The main choice: drawn in the accent colour. */
  primary?: boolean;
};

/**
 * iOS can't present the next sheet or push a screen while a sheet is still
 * sliding away, so the action waits for it to close.
 */
export function afterSheetClose(onClose: () => void, action: () => void) {
  onClose();
  setTimeout(action, Platform.OS === 'ios' ? 400 : 0);
}

/** A bottom sheet of a few choices, each with a hint. */
export function ActionSheet({ title, subtitle, rows, onClose }: { title: string; subtitle?: string; rows: ActionRow[]; onClose: () => void }) {
  const palette = usePalette();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: palette.card, borderColor: palette.border }]} accessibilityViewIsModal>
        <View style={[styles.handle, { backgroundColor: palette.border }]} />
        <Text accessibilityRole="header" style={[styles.sheetTitle, { color: palette.foreground }]} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={[styles.sheetSubtitle, { color: palette.mutedForeground }]}>{subtitle}</Text> : null}
        <ScrollView contentContainerStyle={styles.rows}>
          {rows.map((row) => (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              accessibilityLabel={`${row.label}. ${row.hint}`}
              accessibilityState={{ disabled: !!row.disabled }}
              disabled={row.disabled}
              onPress={row.onPress}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.secondary }, row.disabled && styles.disabled]}
            >
              <View style={[styles.rowIcon, { backgroundColor: row.primary ? palette.primarySoft : palette.secondary }]}>
                <Icon name={row.icon} color={row.primary ? palette.primary : palette.mutedForeground} size={19} />
              </View>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowText, { color: row.primary ? palette.primaryInk : palette.foreground }]}>{row.label}</Text>
                <Text style={[styles.rowHint, { color: palette.mutedForeground }]}>{row.hint}</Text>
              </View>
              <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color={palette.mutedForeground} size={14} />
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── PDFs just made ────────────────────────────────────────────────────────

/** The PDFs just made, each with Open, Share and Print. */
export function MadePdfs({ pdfs, onError }: { pdfs: SavedPdf[]; onError: (message: string | null) => void }) {
  const palette = usePalette();
  const run = async (action: (pdf: SavedPdf) => Promise<void>, pdf: SavedPdf) => {
    onError(null);
    try {
      await action(pdf);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  };
  return (
    <>
      {pdfs.map((pdf) => (
        <Card key={pdf.id} style={styles.pdfCard}>
          <Text style={[styles.pdfName, { color: palette.foreground }]} numberOfLines={2}>{pdf.name}</Text>
          <Muted>
            {pdfContentLabel(pdf)}
            {pdf.pageCount ? ` · ${pdf.pageCount} ${pdf.format === 'smart' ? 'slide' : 'page'}${pdf.pageCount === 1 ? '' : 's'}` : ''}
          </Muted>
          <Button label="Open" icon={{ ios: 'eye', android: 'visibility' }} accessibilityLabel={`Open ${pdf.name}`} onPress={() => void run(openPdf, pdf)} />
          <View style={styles.pair}>
            <Button style={styles.flex} label="Share" variant="secondary" icon={{ ios: 'square.and.arrow.up', android: 'share' }} accessibilityLabel={`Share ${pdf.name}`} onPress={() => void run(sharePdf, pdf)} />
            <Button style={styles.flex} label="Print" variant="secondary" icon={{ ios: 'printer', android: 'print' }} accessibilityLabel={`Print ${pdf.name}`} onPress={() => void run(printPdf, pdf)} />
          </View>
        </Card>
      ))}
    </>
  );
}

function DoneHead({ title, text }: { title: string; text: string }) {
  const palette = usePalette();
  return (
    <View style={styles.doneHead} accessibilityLiveRegion="polite">
      <View style={[styles.doneIcon, { backgroundColor: palette.successSoft }]}>
        <Icon name={{ ios: 'checkmark', android: 'check' }} color={palette.successInk} size={28} />
      </View>
      <Text accessibilityRole="header" style={[styles.doneTitle, { color: palette.foreground }]}>{title}</Text>
      <Muted>{text}</Muted>
    </View>
  );
}

// ─── Exam paper PDF ────────────────────────────────────────────────────────

const STAGE_TEXT: Record<PdfStage, string> = {
  making: 'Making the paper on the server…',
  downloading: 'Downloading the PDF…',
};

/**
 * The questions as a printed exam paper: title, paper set, date, what to print
 * and a watermark, with the teacher's saved paper style (font, columns, logo).
 * Marks and duration come from the source and aren't asked here.
 * While `source` is null (still loading), `placeholder` shows instead.
 */
export function PaperPdfSheet({ source, placeholder, defaultDate, negativeMarks = 0, onClose, onDone }: {
  source: PaperSource | null;
  placeholder?: ReactNode;
  defaultDate?: Date;
  negativeMarks?: number;
  onClose: () => void;
  /** Called instead of onClose when the teacher taps Done after a successful PDF creation. */
  onDone?: () => void;
}) {
  const palette = usePalette();
  const user = useSignedInUser();
  const [title, setTitle] = useState<string | null>(null);
  const [date, setDate] = useState(() => defaultDate ?? new Date());
  const [choice, setChoice] = useState<TestPdfChoice>('answers');
  const [watermark, setWatermark] = useState('');
  const [style, setStyle] = useState<PaperStyle>(DEFAULT_PAPER_STYLE);
  const touchedWatermark = useRef(false);
  const [stage, setStage] = useState<PdfStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<SavedPdf[] | null>(null);

  // The watermark and paper style the teacher used last, as Make PDF starts with.
  useEffect(() => {
    let cancelled = false;
    void loadPdfWatermark(user.id).then((saved) => {
      if (!cancelled && !touchedWatermark.current && saved !== null) setWatermark(saved);
    });
    void loadPaperStyle(user.id).then(({ style: saved }) => {
      if (!cancelled) setStyle(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  const busy = stage !== null;
  // Until the teacher types, the source's own title is shown.
  const titleValue = title ?? source?.title ?? '';
  const marksPer = source?.marksPerQuestion ?? 0;
  const duration = source?.durationMinutes ?? 0;

  const make = async () => {
    if (busy) return;
    if (made) return onClose();
    if (!source) return;
    if (!source.questions.length) return setError('There are no questions to print.');
    setError(null);
    setStage('making');
    const mark = cleanWatermark(watermark);
    setWatermark(mark);
    void savePdfWatermark(user.id, mark);
    try {
      const pdfs = await createPaperPdfs(
        source,
        { title: titleValue, choice, date: dayKey(date), watermark: mark, style },
        setStage
      );
      setMade(pdfs);
    } catch (e) {
      setError(e instanceof PdfRequestError ? e.message : 'Could not make the PDF. Try again.');
    } finally {
      setStage(null);
    }
  };

  const hint = TEST_PDF_CHOICES.find((c) => c.value === choice)?.hint;

  return (
    <FormSheet
      visible
      title={made ? 'PDF ready' : 'Generate PDF'}
      onClose={busy ? () => {} : onClose}
      submitLabel={made ? 'Done' : 'Make PDF'}
      onSubmit={made ? (onDone ?? onClose) : () => void make()}
      submitting={busy}
      error={error}
    >
      {!source ? (
        placeholder ?? null
      ) : made ? (
        <>
          <DoneHead
            title={made.length === 1 ? 'Your paper is ready' : 'Your papers are ready'}
            text="Saved in My PDFs on this phone. Open it, send it to your students, or print it."
          />
          <MadePdfs pdfs={made} onError={setError} />
        </>
      ) : (
        <View style={styles.formContent}>
          <SectionTitle title="Paper details" />
          <Field label="Paper title" value={titleValue} onChangeText={(t) => setTitle(t.slice(0, 200))} placeholder={source.title || 'e.g. Kinematics weekly test'} returnKeyType="done" editable={!busy} />
          <DateField label="Date on the paper" value={date} onChange={setDate} />
          <Card>
            <DetailRow label="Class" value={source.standard || '—'} />
            <DetailRow label="Subject" value={paperSubject(source.questions, source.fallbackSubject) || '—'} />
            <DetailRow label="Questions" value={String(source.questions.length)} />
            <DetailRow label="Total marks" value={`${marksPer * source.questions.length} (+${marksPer}${negativeMarks ? ` / −${negativeMarks}` : ''} each)`} />
            <DetailRow label="Duration" value={`${duration} min`} />
          </Card>

          <SectionTitle title="What to print" />
          <Chips
            choices={TEST_PDF_CHOICES.map((c) => c.value)}
            labels={Object.fromEntries(TEST_PDF_CHOICES.map((c) => [c.value, c.label]))}
            selected={choice}
            onChange={setChoice}
          />
          {hint ? <Muted>{hint}</Muted> : null}

          <SectionTitle title="Watermark" />
          <Field
            label="Watermark text"
            value={watermark}
            onChangeText={(t) => {
              touchedWatermark.current = true;
              setWatermark(t.slice(0, MAX_WATERMARK));
            }}
            maxLength={MAX_WATERMARK}
            placeholder={user.tuition?.name ? `e.g. ${cleanWatermark(user.tuition.name)}` : 'e.g. Your institute name'}
            hint="Optional. Printed lightly across every page. Leave it empty for none."
            returnKeyType="done"
            editable={!busy}
          />
          <Muted>The paper uses your saved paper style (font, columns, spacing and institute logo) from Make PDF.</Muted>

          {/* Animation overlay — covers the form while generating */}
          {busy && stage ? <PdfGeneratingAnimation stage={stage} questionCount={source.questions.length} /> : null}
        </View>
      )}
    </FormSheet>
  );
}

// ─── Smart PDF slides ──────────────────────────────────────────────────────

/**
 * The questions as Smart PDF classroom slides: Make PDF's own slide screen
 * (theme, question area, font, options layout, institute name; remembered per
 * teacher). Questions only: no answers or solutions. While `questions` is null
 * (still loading), `placeholder` shows instead.
 */
export function SmartSlidesSheet({ title, subtitle, questions, standard, fallbackSubject, placeholder, onClose, onDone }: {
  title: string;
  subtitle?: string;
  questions: Question[] | null;
  standard?: string;
  fallbackSubject: string;
  placeholder?: ReactNode;
  onClose: () => void;
  /** Called instead of onClose when the teacher taps Done after successful slide creation. */
  onDone?: () => void;
}) {
  const palette = usePalette();
  const [made, setMade] = useState<SavedPdf | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: palette.background }]}>
        <View style={[styles.header, { borderBottomColor: palette.border, backgroundColor: palette.card }]}>
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={[styles.headerTitle, { color: palette.foreground }]} numberOfLines={1}>
              {made ? 'Slides ready' : 'Smart PDF'}
            </Text>
            {subtitle ? <Text style={[styles.rowHint, { color: palette.mutedForeground }]} numberOfLines={1}>{subtitle}</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={styles.headerBtn}>
            <Icon name={{ ios: 'xmark', android: 'close' }} color={palette.foreground} size={18} />
          </Pressable>
        </View>
        {!questions ? (
          <View style={styles.body}>{placeholder}</View>
        ) : made ? (
          <ScrollView contentContainerStyle={styles.body}>
            <DoneHead title="Your slides are ready" text="Saved in My PDFs on this phone. Open them, show them in class, or share them." />
            <ErrorText message={error} />
            <MadePdfs pdfs={[made]} onError={setError} />
            <Button label="Done" variant="secondary" onPress={onDone ?? onClose} />
          </ScrollView>
        ) : !questions.length ? (
          <View style={styles.body}><Notice title="No questions" text="There are no questions to put on slides." /></View>
        ) : (
          <KeyboardSafeView>
            <SmartPdfScreen
              title={title}
              questions={questions}
              standard={standard}
              subject={paperSubject(questions, fallbackSubject)}
              onMade={setMade}
            />
          </KeyboardSafeView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: 10 },
  formContent: { gap: 16 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 8,
    paddingBottom: Platform.select({ ios: 34, default: 16 }),
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  sheetTitle: { fontSize: 16, fontWeight: '700', paddingHorizontal: 20 },
  sheetSubtitle: { fontSize: 13, paddingHorizontal: 20, marginTop: 2 },
  rows: { paddingHorizontal: 8, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  rowIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowText: { fontSize: 15, fontWeight: '600' },
  rowHint: { fontSize: 12, marginTop: 2 },
  disabled: { opacity: 0.45 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  progressText: { flex: 1, fontSize: 13, lineHeight: 18 },
  doneHead: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  doneIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  pdfCard: { gap: 10 },
  pdfName: { fontSize: 15, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerBtn: { padding: 6 },
  body: { padding: 16, gap: 16 },
});
