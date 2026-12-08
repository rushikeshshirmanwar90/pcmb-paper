import { useGlobalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { confirmAction } from '@/components/account-section';
import { MultiSelectDropdown } from '@/components/multi-select-dropdown';
import { Button, DetailRow, ErrorView, Field, Muted, Notice, SectionTitle, SkeletonCards, useLoad } from '@/components/kit';
import { useCacheKeys } from '@/hooks/use-cache-keys';
import { FlowPage } from '@/screens/teacher/create-test/flow-page';
import { useLeaveCreateTest, useSkipLeaveGuard, useTestDraft } from '@/screens/teacher/create-test/draft';
import { SubjectSelector } from '@/screens/teacher/question-selection/subject-selector';
import { selectedQuestions, selectionProblem } from '@/screens/teacher/question-selection/model';
import { classText, deriveScope, isDerived, scopeId, uniqueLabels } from '@/screens/teacher/create-test/scope';
import { EMPTY_BANK_SCOPE, type BankScope } from '@/screens/teacher/make-pdf/bank-scope';
import { ActionSheet, afterSheetClose, PaperPdfSheet, SmartSlidesSheet } from '@/screens/teacher/pdf-sheets';
import { retakeDraft } from '@/screens/teacher/create-test/retake';
import { schoolApi } from '@/services/school-api';

/**
 * Create Test, page 1 of 2: the test's name, batches and subject, and its questions.
 * Next offers three ways on: continue to create the test, or turn the picked
 * questions into an exam paper PDF or Smart PDF slides (the draft stays, so the
 * test can still be created afterwards).
 */
export function DetailsScreen() {
  const router = useRouter();
  const { draft, update, markSaved } = useTestDraft();
  const leave = useLeaveCreateTest();
  const skipGuard = useSkipLeaveGuard();
  // Shared by both pages of Create Test: the second page doesn't ask again.
  const { testBatches: batchesKey } = useCacheKeys();
  const batches = useLoad(() => schoolApi.testBatches(), [batchesKey], { cacheKey: batchesKey });
  const [tried, setTried] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'choose' | 'pdf' | 'smart' | null>(null);

  // Retake this test: fill the draft once from the earlier test (its questions, batches and marking).
  const { retakeOf } = useGlobalSearchParams<{ retakeOf?: string }>();
  const retakeId = typeof retakeOf === 'string' && retakeOf ? retakeOf : null;
  const needsRetake = !!retakeId && draft.retakeOf !== retakeId;
  const earlier = useLoad(() => schoolApi.test(retakeId!), [retakeId], { enabled: needsRetake });
  const retake = needsRetake && earlier.data && batches.data ? retakeDraft(earlier.data, batches.data) : null;
  const retakeError = retake && 'error' in retake ? retake.error : null;
  useEffect(() => {
    if (retake && !('error' in retake)) update(retake);
  }, [retake, update]);

  const all = batches.data ?? [];
  const labels = uniqueLabels(all);
  const chosen = all.filter((b) => draft.batchIds.includes(b.id));
  const derivation = deriveScope(chosen);
  const derived = isDerived(derivation) ? derivation : null;

  const onBatches = (labelsPicked: string[]) => {
    const ids = labels.filter((l) => labelsPicked.includes(l.label)).map((l) => l.id);
    const next = deriveScope(all.filter((b) => ids.includes(b.id)));
    const nextDerived = isDerived(next) ? next : null;
    const baseChanged = scopeId(nextDerived, '') !== scopeId(derived, '');
    const changed = baseChanged || draft.selections.some(s => !nextDerived?.subjects.includes(s.subject));
    const audienceChanged = ids.length !== draft.batchIds.length || ids.some(id => !draft.batchIds.includes(id));
    const apply = () => {
      const selections = baseChanged ? [] : draft.selections.filter(s => nextDerived?.subjects.includes(s.subject));
      update({ batchIds: ids, ...(audienceChanged ? { studentIds: [], excludedStudentIds: [] } : {}), ...(changed ? { selections, questions: selectedQuestions(selections), subject: selections.map(s => s.subject).join(', '), chapters: [], topics: [], years: [] } : {}) });
      setNotice(changed ? 'Choose subjects for the new batch scope.' : null);
    };
    if (changed && draft.questions.length) confirmAction('Change batch scope?', 'This clears selected questions because the exam, class or permitted subjects changed.', 'Change batches', apply);
    else apply();
  };

  const problem = !draft.title.trim()
    ? 'Give the test a name.'
    : !draft.batchIds.length ? 'Select at least one batch.'
    : !derived ? (isDerived(derivation) || !derivation ? 'Select at least one batch.' : derivation.error)
    : draft.selections.some(s => !derived.subjects.includes(s.subject)) ? 'Select subjects allowed by every chosen batch.'
    : selectionProblem(draft.selections);

  const next = () => {
    setTried(true);
    if (problem) return;
    setSheet('choose');
  };
  const closeSheet = () => setSheet(null);
  const testName = draft.title.trim();
  const questionCount = `${draft.questions.length} question${draft.questions.length === 1 ? '' : 's'}`;

  const scope: BankScope | null = derived
    ? { ...EMPTY_BANK_SCOPE, course: derived.course, standard: derived.standard, exam: derived.exam }
    : null;

  return (
    <>
    <FlowPage
      title="New test"
      subtitle="Step 1 of 2 · Name, batches and questions"
      onBack={leave}
      error={tried ? problem : null}
      footer={<Button label="Next" onPress={next} />}
    >
      <Field label="Test name" value={draft.title} onChangeText={(title) => update({ title })} placeholder="e.g. Kinematics weekly test" maxLength={120} returnKeyType="done" error={tried && !draft.title.trim() ? 'Give the test a name.' : null} />

      {needsRetake && !retakeError ? (earlier.error ? <ErrorView message={earlier.error} onRetry={earlier.reload} /> : <SkeletonCards count={1} lines={2} label="Loading the test to retake" />) : null}
      {retakeError ? <Notice tone="warning" title="Can't retake this test here" text={retakeError} live /> : null}
      {draft.retakeOf && draft.retakeOf === retakeId ? (
        <Notice tone="info" title="Retake" text="The earlier test's questions, batches and marking are filled in. Change anything you like, then tap Next to set the new timing." />
      ) : null}
      {batches.loading && !batches.data ? <SkeletonCards count={1} lines={1} label="Loading batches" /> : null}
      {batches.error && !batches.data ? <ErrorView message={batches.error} onRetry={batches.reload} /> : null}
      {batches.data && !all.length ? <Notice tone="warning" title="No batches yet" text="Your tuition has no batches, so a test can't be set yet." /> : null}
      {all.length ? (
        <MultiSelectDropdown
          label="Batches"
          options={labels.map((l) => l.label)}
          selected={labels.filter((l) => draft.batchIds.includes(l.id)).map((l) => l.label)}
          onSelect={onBatches}
          placeholder="Choose batches"
          selectedLabel={(n) => `${n} batch${n === 1 ? '' : 'es'}`}
          applyOnDone searchable showSelectedChips
          icon={{ ios: 'person.3', android: 'groups', web: 'groups' }}
        />
      ) : null}
      {derivation && !derived && 'error' in derivation ? <Notice tone="warning" text={derivation.error} live /> : null}

      {derived ? <DetailRow label="Exam and class" value={`${derived.exam} · ${classText(derived.standard)}`} /> : null}
      {notice ? <Notice tone="info" text={notice} live onDismiss={() => setNotice(null)} /> : null}

      {scope ? (
        <>
          <SectionTitle title="Questions" />
          <SubjectSelector sessions={draft.selections} base={scope} subjects={derived?.subjects ?? []}
            onChange={selections => {
              const subjectsChanged = selections.length !== draft.selections.length || selections.some(s => !draft.selections.some(old => old.subject === s.subject));
              update({ selections, questions: selectedQuestions(selections), subject: selections.map(s => s.subject).join(', '), ...(subjectsChanged ? { studentIds: [], excludedStudentIds: [] } : {}) });
            }} />
        </>
      ) : derived ? <Muted>Choose a subject to pick questions.</Muted> : null}
    </FlowPage>

    {sheet === 'choose' ? (
      <ActionSheet
        title="What next?"
        subtitle={`${testName} · ${questionCount}`}
        onClose={closeSheet}
        rows={[
          {
            key: 'create',
            label: 'Continue and create test',
            hint: 'Set timing and marking; every student of the selected batches can take it',
            icon: { ios: 'list.clipboard', android: 'assignment' },
            primary: true,
            onPress: () => afterSheetClose(closeSheet, () => router.push('/create-test/setup' as Href)),
          },
          {
            key: 'pdf',
            label: 'Generate PDF',
            hint: 'Exam paper with answer key or solutions, to print or share',
            icon: { ios: 'doc.richtext', android: 'picture_as_pdf' },
            onPress: () => afterSheetClose(closeSheet, () => setSheet('pdf')),
          },
          {
            key: 'smart',
            label: 'Generate Smart PDF',
            hint: 'Classroom slides: one question per 16:9 slide, with room to write',
            icon: { ios: 'rectangle.on.rectangle', android: 'slideshow' },
            onPress: () => afterSheetClose(closeSheet, () => setSheet('smart')),
          },
        ]}
      />
    ) : null}
    {sheet === 'pdf' ? (
      <PaperPdfSheet
        source={{
          title: testName,
          questions: draft.questions,
          standard: derived?.standard,
          fallbackSubject: draft.subject,
          marksPerQuestion: Number(draft.correct) || 4,
          durationMinutes: Number(draft.minutes) || 60,
        }}
        negativeMarks={Number(draft.wrong) || 0}
        onClose={closeSheet}
        onDone={() => { skipGuard(() => router.dismissAll()); }}
      />
    ) : null}
    {sheet === 'smart' ? (
      <SmartSlidesSheet
        title={testName}
        subtitle={`${testName} · ${questionCount}`}
        questions={draft.questions}
        standard={derived?.standard}
        fallbackSubject={draft.subject}
        onClose={closeSheet}
        onDone={() => { skipGuard(() => router.dismissAll()); }}
      />
    ) : null}
    </>
  );
}
