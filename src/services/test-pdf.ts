import { deriveSubjects, subjectHeader } from '@/screens/teacher/make-pdf/pdf-subjects';
import type { PaperDetails, SavedPdf } from '@/services/pdf-library';
import { createPdfsFor, createQuestionsPdf, PDF_CHOICES, type PdfChoice, type PdfStage } from '@/services/question-pdf';
import type { TestQuestionCopy, TestSummary } from '@/services/school-api';
import { printedClass } from '@/screens/teacher/create-test/scope';
import type { PaperStyle } from '@/shared/paper-style';
import type { Question } from '@/types/pcmb';

// A test's questions as a printed exam paper: the same server-made PDF as
// Make PDF (header, marks, date, duration, watermark, the teacher's paper style
// and logo), saved to My PDFs. Used for a saved test (Test Room card menu) and
// for a test still being created (Create Test, after picking questions).
// Nothing in the test or the question bank changes.

/** What a test's PDF can hold: Make PDF's three choices, plus the question paper alone to hand out. */
export type TestPdfChoice = 'questions' | PdfChoice;

export const TEST_PDF_CHOICES: { value: TestPdfChoice; label: string; hint: string }[] = [
  { value: 'questions', label: 'Question paper only', hint: 'One PDF to hand out; no answers in it' },
  ...PDF_CHOICES,
];

/** The questions and fixed details a paper is printed from. */
export interface PaperSource {
  title: string;
  questions: Question[];
  standard?: string;
  /** Printed when the questions name no subject. */
  fallbackSubject: string;
  marksPerQuestion: number;
  durationMinutes: number;
}

/** What the teacher picks for this paper. */
export interface PaperPdfSettings {
  title: string;
  choice: TestPdfChoice;
  /** The day printed on the paper, yyyy-mm-dd. */
  date: string;
  watermark: string;
  style: PaperStyle;
}

/** A saved test's question copies as the PDF maker takes them, in the test's order. */
export function testQuestionsForPdf(copies: TestQuestionCopy[]): Question[] {
  return copies.map((q, i) => ({ ...q, _id: q.sourceId || `test:${i}`, questionNumber: i + 1 }));
}

/** A saved test as a paper source. */
export function paperSourceFromTest(test: TestSummary, copies: TestQuestionCopy[]): PaperSource {
  return {
    title: test.title,
    questions: testQuestionsForPdf(copies),
    // A test for both classes prints "11th & 12th".
    standard: test.standard ? printedClass(test.standard) : undefined,
    fallbackSubject: test.subject,
    marksPerQuestion: test.marksPerQuestion,
    durationMinutes: test.durationMinutes,
  };
}

/** The subject line printed on the PDF: each subject for a combined test, as Make PDF does. */
export function paperSubject(questions: Question[], fallback: string): string {
  return subjectHeader(deriveSubjects(questions)) || fallback;
}

/** Makes the paper (or the paper and answer key as two PDFs) and saves it to My PDFs. */
export async function createPaperPdfs(
  source: PaperSource,
  settings: PaperPdfSettings,
  onStage?: (stage: PdfStage) => void
): Promise<SavedPdf[]> {
  const paper: PaperDetails = {
    // Not asked for: always set 1, Make PDF's default.
    paperSet: '1',
    date: settings.date,
    durationMinutes: source.durationMinutes,
    watermark: settings.watermark || undefined,
    style: settings.style,
  };
  const opts = {
    title: settings.title.trim() || source.title,
    questions: source.questions,
    marksPerQuestion: source.marksPerQuestion,
    standard: source.standard,
    subject: paperSubject(source.questions, source.fallbackSubject),
    paper,
  };
  if (settings.choice === 'questions') return [await createQuestionsPdf({ ...opts, content: 'questions' }, onStage)];
  return createPdfsFor(opts, settings.choice, onStage);
}
