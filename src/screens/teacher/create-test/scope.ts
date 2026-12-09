// What the chosen batches mean for a new test: their shared course, exam and class,
// the subjects they allow, and the question-bank scope that follows. Plain functions,
// so each rule is tested without a screen. The server checks the same rules again
// (papers/src/lib/test-access.ts, sharedScope); change both together.

export interface TestBatch {
  id: string;
  name: string;
  program: string | null;
  standard: string | null;
  /** Taught both 11th and 12th (then `standard` is null). Older servers don't send it. */
  bothStandards?: boolean;
  subjects: string[];
  questionBank: 'JEE' | 'NEET' | null;
}

/** The class a test's questions come from when its batches are taught both 11th and 12th. */
export const BOTH_CLASSES = 'both';

/** "Class 12", or "11th & 12th" for both. */
export const classText = (standard: string) => (standard === BOTH_CLASSES ? '11th & 12th' : `Class ${standard.replace(/\D/g, '')}`);

/** The class as printed on a paper: "12th", or "11th & 12th" for both. */
export const printedClass = (standard: string) => (standard === BOTH_CLASSES ? '11th & 12th' : standard);

export interface Derived {
  course: 'Competitive';
  exam: 'JEE' | 'NEET';
  standard: string;
  subjects: string[];
  /** "Competitive / JEE / Class 12", or "… / 11th & 12th" */
  label: string;
}

const COMPETITIVE_SUBJECTS: Record<'JEE' | 'NEET', string[]> = { JEE: ['Physics', 'Chemistry', 'Mathematics'], NEET: ['Physics', 'Chemistry', 'Biology'] };

/** The shared scope of the chosen batches, null when none is chosen, or the reason they don't fit together. */
export function deriveScope(batches: TestBatch[]): Derived | { error: string } | null {
  if (!batches.length) return null;
  const without = batches.find((b) => !b.questionBank);
  if (without) return { error: `There is no question bank for ${without.name} yet, so a test can't be set for it.` };
  const banks = new Set(batches.map((b) => b.questionBank));
  if (banks.size > 1) {
    const kinds = [...new Set(batches.map((b) => b.questionBank ?? b.program ?? 'No exam'))];
    return { error: `${kinds.join(' and ')} batches can't share one test. Choose batches of the same exam.` };
  }
  const exam = batches[0].questionBank as 'JEE' | 'NEET';
  // The test covers every class its batches are taught (the server decides the same): 11th and 12th
  // batches together, or a batch of both classes with any other, take questions from both classes.
  const standards = new Set(batches.map((b) => b.standard).filter(Boolean));
  const mixed = standards.size > 1 || (standards.size === 1 && batches.some((b) => !b.standard && b.bothStandards));
  const standard = mixed ? BOTH_CLASSES : [...standards][0] ?? BOTH_CLASSES;
  const subjects = COMPETITIVE_SUBJECTS[exam].filter((s) => batches.every((b) => b.subjects.includes(s)));
  return { course: 'Competitive', exam, standard, subjects, label: `Competitive / ${exam} / ${classText(standard)}` };
}

export const isDerived = (d: ReturnType<typeof deriveScope>): d is Derived => !!d && !('error' in d);

/** The same scope and subject, or '' when either changed: the filters and picked questions then no longer apply. */
export const scopeId = (d: Derived | null, subject: string) => (d ? `${d.exam}|${d.standard}|${subject}` : '');

/** Whether a duplicate display name needs a suffix to tell two apart. */
export function uniqueLabels<T extends { id: string; name: string }>(rows: T[]): { id: string; label: string }[] {
  return rows.map((row) => ({ id: row.id, label: rows.filter((o) => o.name === row.name).length > 1 ? `${row.name} (${row.id.slice(-4)})` : row.name }));
}
