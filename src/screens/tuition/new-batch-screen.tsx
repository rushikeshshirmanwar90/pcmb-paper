import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, Button, Card, ErrorText, ErrorView, Field, LoadingView, Muted, Notice, SectionTitle, useLoad } from '@/components/kit';
import { DropdownSelect } from '@/components/dropdown-select';
import { MultiSelectDropdown } from '@/components/multi-select-dropdown';
import {
  academicYearChoices,
  academicYearOf,
  formatAcademicYear,
  OFFERED_PROGRAMS,
  PROGRAM_INFO,
  PROGRAM_LABELS,
  subjectProblem,
  type Program,
  type SchoolSubject,
} from '@/constants/school';
import { bumpDataVersion } from '@/context/data-version';
import { useTabNavigation } from '@/context/tab-context';
import { StackScreen, useDiscardGuard, useGoBack } from '@/components/stack-screen';
import { suggestBatchName } from '@/screens/tuition/admin-filters';
import { InfoRow, programTone } from '@/screens/tuition/admin-ui';
import { batchHref } from '@/screens/tuition/batch-nav';
import { showStudents } from '@/screens/tuition/people-nav';
import { BATCH_CLASSES, BOTH, bankNote, CLASS_LABELS, CLASS_WORDS, classLabel, SetupActions, SubjectHint, TextLink, yearLabel, type BatchClass } from '@/screens/tuition/tuition-batches';
import { tuitionApi, type Batch } from '@/services/tuition-api';

const yearLabels = (years: string[]) => Object.fromEntries(years.map((y) => [y, formatAcademicYear(y)]));

/** The value shown as `label` in a dropdown (dropdowns list labels), or null. */
const valueOf = <T extends string>(choices: readonly T[], labels: Partial<Record<T, string>>, label: string): T | null =>
  choices.find((c) => (labels[c] ?? c) === label) ?? null;

/** Loads the existing batch names first, so the suggested name and the duplicate check see them. */
export function NewBatchScreen() {
  const goBack = useGoBack();
  const { data, error, loading, reload } = useLoad(() => tuitionApi.batches(), []);
  if (loading) {
    return (
      <StackScreen title="Create Batch" onBack={goBack}>
        <LoadingView label="Loading…" />
      </StackScreen>
    );
  }
  if (!data) {
    return (
      <StackScreen title="Create Batch" onBack={goBack}>
        <ErrorView message={`Couldn't load the batches. ${error ?? ''}`} onRetry={reload} />
      </StackScreen>
    );
  }
  return <NewBatchForm batches={data} />;
}

/**
 * Making a batch in one short form: program, class (11th, 12th, or both when
 * the batch is taught both classes' syllabus), academic year, a suggested name
 * and the program's subjects. Teachers, the classroom and
 * timings come after, from the next steps it shows. "Create another batch"
 * keeps the program, class and year and suggests the next name.
 */
function NewBatchForm({ batches }: { batches: Batch[] }) {
  const router = useRouter();
  const goBack = useGoBack();
  const { goToTab } = useTabNavigation();
  const currentYear = academicYearOf();
  const years = academicYearChoices(currentYear);
  const [program, setProgram] = useState<Program | null>(null);
  // 11th, 12th, or both in the one batch.
  const [standard, setStandard] = useState<BatchClass | null>(null);
  const [academicYear, setAcademicYear] = useState(currentYear);
  /** The name typed; null while the suggestion is used. */
  const [typedName, setTypedName] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<SchoolSubject[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The batches made on this screen; the last one shows after creating it. */
  const [made, setMade] = useState<Batch[]>([]);
  const [showingMade, setShowingMade] = useState(false);

  const taken = [...batches, ...made].map((b) => b.name);
  const suggestion = program && standard ? suggestBatchName(`${PROGRAM_INFO[program].label} ${CLASS_WORDS[standard]}`, taken) : '';
  const name = typedName ?? suggestion;
  const problem = program ? subjectProblem(program, subjects) : null;
  const last = made[made.length - 1];

  // After "Create another" the program, class and year are kept, so only edits since then count.
  const subjectsEdited = program !== null && subjects.join() !== PROGRAM_INFO[program].subjects.join();
  const dirty = !showingMade && (made.length ? typedName !== null || subjectsEdited : !!(program || standard) || typedName !== null || academicYear !== currentYear);
  const allowLeave = useDiscardGuard(dirty && !saving, 'Discard batch draft?', 'Your unsaved batch details will be lost.');

  const pickProgram = (next: Program) => {
    setProgram(next);
    setSubjects([...PROGRAM_INFO[next].subjects]);
    setError(null);
  };

  const create = async () => {
    if (!program) return setError('Choose the program.');
    if (!standard) return setError('Choose the class: 11th, 12th or both.');
    if (!name.trim()) return setError('Enter a batch name.');
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    try {
      const batch = await tuitionApi.createBatch({ program, standard, academicYear, name: name.trim(), subjects });
      bumpDataVersion();
      setMade((m) => [...m, batch]);
      setShowingMade(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the batch.");
    } finally {
      setSaving(false);
    }
  };

  // Same program, class and year; the next free name; the program's subjects again.
  const another = () => {
    setShowingMade(false);
    setTypedName(null);
    if (program) setSubjects([...PROGRAM_INFO[program].subjects]);
    setError(null);
  };

  /** Swaps this screen for the batch (or one of its screens), so the form isn't left in the history. */
  const open = (id: string, page?: 'teachers' | 'schedule') => {
    allowLeave();
    router.replace(batchHref(id, page));
  };

  if (showingMade && last) {
    return (
      <StackScreen
        title="Batch created"
        onBack={goBack}
        footer={
          <>
            <Button label="Open the batch" icon={{ ios: 'square.grid.2x2', android: 'grid_view' }} onPress={() => open(last.id)} />
            <Button label="Create another batch" variant="tonal" onPress={another} />
            <Button label="Done" variant="secondary" onPress={goBack} />
          </>
        }
      >
        <Notice
          tone="success"
          title={`${last.name} created`}
          text={made.length > 1 ? `${made.length} batches created: ${made.map((b) => b.name).join(', ')}.` : "It's on your Batches list now."}
          live
        />
        <Card style={styles.listCard}>
          <View style={styles.detailBadges}>
            <Badge label={PROGRAM_LABELS[last.program]} tone={programTone(last.program)} />
            <Badge label={classLabel(last)} />
            {yearLabel(last) ? <Badge label={yearLabel(last)!} /> : null}
          </View>
          <InfoRow icon={{ ios: 'book', android: 'menu_book' }} label="Subjects" value={last.subjects.join(', ')} last />
        </Card>
        <SectionTitle title="Next steps, when you're ready" />
        <SetupActions
          batch={last}
          steps={['teachers', 'students', 'timings']}
          onTeachers={() => open(last.id, 'teachers')}
          onStudents={() => {
            showStudents(last.id);
            goBack();
            goToTab('people');
          }}
          onTimings={() => open(last.id, 'schedule')}
        />
      </StackScreen>
    );
  }

  return (
    <StackScreen
      title="Create Batch"
      onBack={goBack}
      footer={
        <>
          <ErrorText message={error} />
          <Button label="Create Batch" onPress={() => void create()} loading={saving} />
        </>
      }
    >
      <View style={styles.group}>
        <Muted>Fields marked * are required.</Muted>
        {/* Each choice is a dropdown list: one program, one class and one year per batch. */}
        <DropdownSelect
          label="Program"
          required
          options={OFFERED_PROGRAMS.map((p) => PROGRAM_LABELS[p])}
          selected={program ? PROGRAM_LABELS[program] : ''}
          placeholder="Select program"
          onSelect={(label) => { const next = valueOf(OFFERED_PROGRAMS, PROGRAM_LABELS, label); if (next) pickProgram(next); }}
        />
        {program ? <Muted>{bankNote(program)}</Muted> : null}
        <DropdownSelect
          label="Class"
          required
          options={BATCH_CLASSES.map((c) => CLASS_LABELS[c])}
          selected={standard ? CLASS_LABELS[standard] : ''}
          placeholder="Select class"
          onSelect={(label) => { const next = valueOf(BATCH_CLASSES, CLASS_LABELS, label); if (next) { setStandard(next); setError(null); } }}
        />
        {standard === BOTH ? <Muted>One batch for students of both classes: the 11th and 12th syllabus are both taught, and tests can use questions from either.</Muted> : null}
        <DropdownSelect
          label="Academic year"
          required
          options={years.map((y) => yearLabels(years)[y])}
          selected={yearLabels(years)[academicYear] ?? ''}
          placeholder="Select academic year"
          onSelect={(label) => { const next = valueOf(years, yearLabels(years), label); if (next) setAcademicYear(next); }}
        />
        <Field
          label="Batch name *"
          value={name}
          onChangeText={setTypedName}
          placeholder={program && standard ? suggestion : 'e.g. NEET 11th A'}
          hint={typedName === null ? (suggestion ? 'Suggested from the program and class. You can change it.' : 'Pick the program and class for a suggested name.') : undefined}
          maxLength={80}
        />
        {typedName !== null && suggestion && typedName !== suggestion ? <TextLink label={`Use “${suggestion}”`} onPress={() => setTypedName(null)} /> : null}
        {program ? (
          <>
            <MultiSelectDropdown
              label="Subjects *"
              options={[...PROGRAM_INFO[program].allowed]}
              selected={subjects}
              placeholder="Select subjects"
              selectedLabel={(n) => `${n} subject${n === 1 ? '' : 's'} selected`}
              applyOnDone
              showSelectedChips
              // Kept in the program's own order, whatever order they were ticked in.
              onSelect={(picked) => setSubjects(PROGRAM_INFO[program].allowed.filter((s) => picked.includes(s)))}
            />
            <SubjectHint program={program} problem={problem} />
          </>
        ) : (
          <Muted>Pick a program to see its subjects.</Muted>
        )}
        <Muted>Add teachers, a classroom and sessions after creating the batch.</Muted>
      </View>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 12 },
  listCard: { paddingVertical: 0 },
  detailBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 12 },
});
