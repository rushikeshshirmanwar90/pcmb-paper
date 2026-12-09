import React, { useMemo } from 'react';
import { ErrorView, LoadingView, useLoad } from '@/components/kit';
import { ActionSheet, afterSheetClose, PaperPdfSheet, SmartSlidesSheet, type ActionRow } from '@/screens/teacher/pdf-sheets';
import { dateTimeLabel, schoolApi, type TestSummary } from '@/services/school-api';
import { paperSourceFromTest } from '@/services/test-pdf';

// The ⋯ menu on a Test Room card: download the test as a PDF paper or as Smart PDF slides, or open its results.

/** The bottom sheet a test card's ⋯ button opens. */
export function TestCardMenu({ test, onClose, onDownload, onSmart, onResults, onRetake }: {
  test: TestSummary;
  onClose: () => void;
  onDownload: () => void;
  onSmart: () => void;
  onResults: () => void;
  onRetake: () => void;
}) {
  const closed = test.status === 'closed';
  const rows: ActionRow[] = [
    {
      key: 'pdf',
      label: 'Download PDF',
      hint: 'Exam paper with answer key or solutions, saved to My PDFs',
      icon: { ios: 'arrow.down.doc', android: 'picture_as_pdf' },
      onPress: () => afterSheetClose(onClose, onDownload),
    },
    {
      key: 'smart',
      label: 'Generate Smart PDF',
      hint: 'Classroom slides: one question per 16:9 slide, with room to write',
      icon: { ios: 'rectangle.on.rectangle', android: 'slideshow' },
      onPress: () => afterSheetClose(onClose, onSmart),
    },
    {
      key: 'results',
      label: 'View result',
      hint: closed
        ? `${test.submitted}/${test.batchStudents} submitted${test.averageScore !== null ? ` · average ${test.averageScore}/${test.maxScore}` : ''}`
        : test.status === 'open'
          ? `Ready when the test closes · ${dateTimeLabel(test.closesAt)}`
          : 'Ready once the test has run and closed',
      icon: { ios: 'chart.bar.xaxis', android: 'leaderboard' },
      onPress: () => afterSheetClose(onClose, onResults),
      disabled: !closed,
    },
    {
      key: 'retake',
      label: 'Retake this test',
      hint: closed
        ? 'A new test with the same questions for the same batches; you set the new timing'
        : 'Available once the test has closed',
      icon: { ios: 'arrow.clockwise', android: 'replay' },
      onPress: () => afterSheetClose(onClose, onRetake),
      disabled: !closed,
    },
  ];
  return <ActionSheet title={test.title} rows={rows} onClose={onClose} />;
}

/** A saved test as an exam paper PDF. Marks, duration, class and subjects are the test's own. */
export function TestPdfSheet({ test, onClose }: { test: TestSummary; onClose: () => void }) {
  // The questions as the test holds them, not the bank's current versions.
  const detail = useLoad(() => schoolApi.test(test.id), [test.id]);
  const source = useMemo(() => (detail.data ? paperSourceFromTest(detail.data.test, detail.data.questions) : null), [detail.data]);
  return (
    <PaperPdfSheet
      source={source}
      placeholder={detail.error ? <ErrorView message={detail.error} onRetry={detail.reload} /> : <LoadingView label="Loading the test's questions…" />}
      defaultDate={new Date(test.opensAt)}
      negativeMarks={test.negativeMarks}
      onClose={onClose}
    />
  );
}

/** A saved test as Smart PDF classroom slides. */
export function TestSmartPdfSheet({ test, onClose }: { test: TestSummary; onClose: () => void }) {
  const detail = useLoad(() => schoolApi.test(test.id), [test.id]);
  const source = useMemo(() => (detail.data ? paperSourceFromTest(detail.data.test, detail.data.questions) : null), [detail.data]);
  return (
    <SmartSlidesSheet
      title={test.title}
      subtitle={test.title}
      questions={source?.questions ?? null}
      standard={test.standard || undefined}
      fallbackSubject={test.subject}
      placeholder={detail.error ? <ErrorView message={detail.error} onRetry={detail.reload} /> : <LoadingView label="Loading the test's questions…" />}
      onClose={onClose}
    />
  );
}
