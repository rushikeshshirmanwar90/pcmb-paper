// "Retake this test" (Test Room card menu): a new test with an earlier test's
// questions, for its batches, with its marking. Plain functions, so the rules
// are tested without a screen. The new test gets its own timing on page 2, and
// is open to every student of its batches like any new test.
import { EMPTY_BANK_SCOPE } from '../make-pdf/bank-scope';
import { pickerQuestions } from '../test-questions';
import { deriveScope, isDerived, type TestBatch } from './scope';
import type { SubjectSelection } from '../question-selection/model';
import type { TestDraft } from './draft';
import type { TestDetail } from '../../../services/school-api';
import type { Question } from '../../../types/pcmb';

/** " (Retake)" after the earlier title; a retake of a retake doesn't stack them. */
export function retakeTitle(title: string): string {
  const base = title.trim().replace(/\s*\(Retake\)$/i, '');
  return `${base} (Retake)`.slice(0, 120);
}

/**
 * What the Create Test draft starts with for a retake of `detail`, or the
 * reason it can't (e.g. the teacher no longer has any of its batches).
 * `batches` are the batches the teacher can set tests for now.
 */
export function retakeDraft(detail: Pick<TestDetail, 'test' | 'questions'>, batches: TestBatch[]): Partial<TestDraft> | { error: string } {
  const { test } = detail;
  const wanted = (test.batches ?? [test.batch]).map((b) => b.id);
  const chosen = batches.filter((b) => wanted.includes(b.id));
  if (!chosen.length) return { error: "You can't set tests for this test's batches any more, so it can't be retaken from here." };
  const derived = deriveScope(chosen);
  if (!isDerived(derived)) return { error: derived?.error ?? 'Choose batches for the retake.' };

  // The saved questions, as the picker holds them, grouped by subject in the order they appear.
  const questions = pickerQuestions(detail.questions);
  const fallback = test.subject.split(',')[0]?.trim() ?? '';
  const bySubject = new Map<string, typeof questions>();
  for (const q of questions) {
    const subject = (q.subject || fallback).trim() as Question['subject'];
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), { ...q, subject }]);
  }
  const selections: SubjectSelection[] = [...bySubject].map(([subject, picked]) => ({
    subject,
    scope: { ...EMPTY_BANK_SCOPE, course: derived.course, standard: derived.standard, exam: derived.exam, subject, chapters: [], topics: [], years: [], search: '' },
    questions: picked,
  }));
  const missing = selections.find((s) => !derived.subjects.includes(s.subject));
  if (missing) return { error: `${missing.subject} isn't a subject every batch of this test allows now, so it can't be retaken from here.` };

  return {
    title: retakeTitle(test.title),
    batchIds: chosen.map((b) => b.id),
    selections,
    questions: selections.flatMap((s) => s.questions),
    subject: selections.map((s) => s.subject).join(', '),
    studentIds: [],
    excludedStudentIds: [],
    audienceMode: 'all',
    correct: String(test.marksPerQuestion),
    wrong: String(test.negativeMarks ?? 0),
    minutes: String(test.durationMinutes),
    retakeOf: test.id,
  };
}
