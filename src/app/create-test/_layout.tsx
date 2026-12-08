import { Stack, useGlobalSearchParams } from 'expo-router';
import { CreateTestLeaveGuard, CreateTestProvider } from '@/screens/teacher/create-test/draft';
import { getSavedPdf, loadPdfQuestions } from '@/services/pdf-library';
import { EMPTY_BANK_SCOPE } from '@/screens/teacher/make-pdf/bank-scope';
import type { SubjectSelection } from '@/screens/teacher/question-selection/model';

/**
 * The two full-screen Create Test pages share one draft, so going back and forth keeps everything.
 * ?retakeOf=<testId> (Retake this test) makes page 1 fill the draft from that test.
 * ?pdfId=<id> (Use as a test from a saved PDF) pre-fills title, questions and subject,
 *   then opens directly on page 2 (batch + schedule).
 */
export default function CreateTestLayout() {
  const { batchId, pdfId } = useGlobalSearchParams<{ batchId?: string; pdfId?: string }>();

  // Build the initial draft patch from the saved PDF — synchronous, runs once at mount.
  const initialDraft = (() => {
    if (!pdfId) return undefined;
    const pdf = getSavedPdf(pdfId);
    if (!pdf) return undefined;
    const questions = loadPdfQuestions(pdfId) ?? [];
    // Group questions by subject to build SubjectSelection[], matching the draft structure.
    const bySubject = new Map<string, typeof questions>();
    for (const q of questions) {
      const sub = q.subject || pdf.subject || '';
      bySubject.set(sub, [...(bySubject.get(sub) ?? []), q]);
    }
    const selections: SubjectSelection[] = [...bySubject].map(([subject, qs]) => ({
      subject,
      scope: { ...EMPTY_BANK_SCOPE, subject, chapters: [], topics: [], years: [], search: '' },
      questions: qs,
    }));
    const subject = selections.map((s) => s.subject).filter(Boolean).join(', ') || pdf.subject || '';
    return {
      title: pdf.name,
      questions,
      selections,
      subject,
      fromPdfId: pdfId,
    };
  })();

  return (
    <CreateTestProvider
      initialBatchIds={typeof batchId === 'string' && batchId ? [batchId] : []}
      initialDraft={initialDraft}
    >
      <CreateTestLeaveGuard>
        <Stack screenOptions={{ headerShown: false }} />
      </CreateTestLeaveGuard>
    </CreateTestProvider>
  );
}
