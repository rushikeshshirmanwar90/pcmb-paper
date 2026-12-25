import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QuestionActionMenu, type MenuAnchor, type QuestionAction } from './action-menu';
import { SelectedReorderList } from './reorder-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, DetailSheet, ErrorView, Field, Icon, Muted, Notice, SkeletonCards, useLoad, usePalette } from '@/components/kit';
import { useCacheKeys } from '@/hooks/use-cache-keys';
import { QuestionEditor } from './question-editor';
import { EditTip } from './edit-tip';
import { haptic } from '@/design/haptics';
import { Explanation } from '@/components/explanation';
import { Diagrams } from '@/components/diagrams';
import { confirmAction } from '@/components/confirm-action';
import { DropdownSelect } from '@/components/dropdown-select';
import { MultiSelectDropdown } from '@/components/multi-select-dropdown';
import { KeyboardSafeView } from '@/components/keyboard-safe-view';
import { fetchBankOptions, fetchBankPage, fetchBankRandom } from '@/services/pdf-questions';
import { bankBody, bankKey, hasPyqSource, LEVEL_OPTIONS, sourceOptions, withChapters, type BankScope } from '@/screens/teacher/make-pdf/bank-scope';
import { SelectionCard, SelectedQuestionRow } from './question-card';
import { addQuestions, moveQuestion, removeQuestion, replaceQuestion } from '@/screens/teacher/make-pdf/model';
import { QuestionPreview, questionMeta } from '@/screens/teacher/make-pdf/question-preview';
import { MAX_SELECTED, selectedCount, selectSubjects, type SubjectSelection } from './model';
import type { Question } from '@/types/pcmb';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

const PAGE_SIZE = 20;

/**
 * Questions for one or more subjects: pick the subjects, then each subject's
 * button opens its question bank. A subject's count is simply what's picked
 * there; nothing is pre-filled. Shared by Create Test, Edit test and Make PDF.
 */
export function SubjectSelector({ sessions, onChange, subjects, base, label = 'Subjects', searchable, allowReplace = true }: {
  sessions: SubjectSelection[]; onChange: (sessions: SubjectSelection[]) => void;
  subjects: string[]; base: BankScope; label?: string; searchable?: boolean;
  /** Offer "Replace Question" (a test feature); Make a paper turns it off. */
  allowReplace?: boolean;
}) {
  const [active, setActive] = useState<string | null>(null);
  const current = useRef(sessions);
  useEffect(() => { current.current = sessions; });
  const changeSubjects = (names: string[]) => {
    const apply = () => onChange(selectSubjects(sessions, names, base));
    const lost = sessions.filter(s => !names.includes(s.subject) && s.questions.length);
    if (lost.length) {
      const count = lost.reduce((n, s) => n + s.questions.length, 0);
      confirmAction('Remove subjects?', `${lost.map(s => s.subject).join(', ')} will be removed, along with ${count} selected question${count === 1 ? '' : 's'}. Questions from other subjects are kept.`, 'Remove', apply);
    } else apply();
  };
  const index = sessions.findIndex(s => s.subject === active);
  const total = selectedCount(sessions);
  return <View style={{ gap: 12 }}>
    <MultiSelectDropdown label={label} searchable={searchable} options={subjects} selected={sessions.map(s => s.subject)} onSelect={changeSubjects}
      placeholder="Select subjects" selectedLabel={n => `${n} Subject${n === 1 ? '' : 's'} Selected`} applyOnDone showSelectedChips={false} />
    {sessions.map(s => {
      const n = s.questions.length;
      return <Button key={s.subject} label={n ? `${s.subject}: ${n} question${n === 1 ? '' : 's'} · Change` : `${s.subject}: Choose questions`}
        variant={n ? 'secondary' : 'tonal'} icon={n ? { ios: 'checkmark.circle', android: 'check_circle' } : { ios: 'plus.circle', android: 'add_circle' }}
        onPress={() => setActive(s.subject)} />;
    })}
    {sessions.length ? <Muted>{total ? `Total: ${total} question${total === 1 ? '' : 's'}` : 'Open a subject to choose its questions: tick them one by one, or add some at random.'}</Muted> : null}
    {index >= 0 ? <SubjectBrowser key={active} session={sessions[index]} subjects={sessions.map(s => s.subject)}
      totalSelected={total} allowReplace={allowReplace}
      onChange={session => onChange(current.current.map(s => s.subject === session.subject ? session : s))}
      onSubject={setActive} onClose={() => setActive(null)} /> : null}
  </View>;
}

function SubjectBrowser({ session, subjects, totalSelected, allowReplace, onChange, onSubject, onClose }: {
  session: SubjectSelection; subjects: string[]; totalSelected: number; allowReplace: boolean;
  onChange: (session: SubjectSelection) => void; onSubject: (subject: string) => void; onClose: () => void;
}) {
  const palette = usePalette();
  const live = useRef({ session, totalSelected });
  useEffect(() => { live.current = { session, totalSelected }; });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);  const scope = session.scope;
  const key = bankKey(scope);
  const liveKey = useRef(key);
  useEffect(() => { liveKey.current = key; }, [key]);
  const body = useMemo(() => bankBody(scope), [scope]);
  // The lists of chapters, topics and years come from the subject and sources only, not from the
  // chapters or topics picked: picking a chapter must not reload them (the Topics field would vanish
  // while they load) or shrink the Chapters list to what's picked.
  const listsBody = useMemo(() => bankBody({ ...scope, chapters: [], topics: [], years: [], levels: [], search: '' }), [scope]);
  const listsKey = JSON.stringify(listsBody);
  // Kept per scope: going back to filters already seen shows their lists at once, without a new request.
  const optionsKey = useCacheKeys().bankOptions(listsKey);
  const options = useLoad(async () => ({ key: listsKey, data: await fetchBankOptions(listsBody) }), [listsKey, optionsKey], { cacheKey: optionsKey });
  const [pages, setPages] = useState<{ key: string; items: Question[]; total: number; page: number; more: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // When the last "Add at random" fell short, what happened, shown right under its button. A full add shows nothing:
  // the selected count above updates and the box is ready for the next number.
  // While it shows, the number box and its button are hidden; "Edit number of questions" brings them back.
  const [added, setAdded] = useState<{ tone: 'warning'; title: string; text: string } | null>(null);
  // After a full random selection: how many it made the subject hold. In place of the number box and
  // button, only "N questions selected" shows, until the selection changes (a tick, a removal) or a filter does.
  const [randomDone, setRandomDone] = useState<number | null>(null);
  // How many the running "Add at random" asked for, for its loading line.
  const [adding, setAdding] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const paging = useRef(false);
  const generation = useRef(0);
  const randomBusy = useRef(false);
  const [working, setWorking] = useState(false);
  const [retry, setRetry] = useState(0);
  const [review, setReview] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [preview, setPreview] = useState<Question | null>(null);
  const [menu, setMenu] = useState<{ question: Question; anchor: MenuAnchor } | null>(null);
  // The question being edited for this paper or test (its own copy; the bank is never changed).
  const [editing, setEditing] = useState<Question | null>(null);
  const pendingAction = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!menu && pendingAction.current) {
      const action = pendingAction.current; pendingAction.current = null; action();
    }
  }, [menu]);
  const [reorder, setReorder] = useState(false);
  const [removed, setRemoved] = useState<{ question: Question; index: number } | null>(null);
  // How many questions this subject should have, picked at random: empty until the teacher types one.
  const [randomText, setRandomText] = useState('');
  // The most this subject can hold: the overall limit less what the other subjects have.
  const roomForSubject = Math.max(0, MAX_SELECTED - (totalSelected - session.questions.length));
  const randomWanted = Math.min(Number(randomText) || 0, roomForSubject);
  // Set while asking whether to replace the questions already selected or keep them and fill up to the number.
  const [askKeep, setAskKeep] = useState<number | null>(null);
  // The form comes first: no questions are loaded or shown until the teacher taps Show questions.
  // Changing a filter afterwards hides them again until the next tap.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!shown) return;
    let cancelled = false;
    generation.current++;
    Promise.resolve().then(() => { if (!cancelled) { setLoading(true); setLoadingMore(false); setError(null); paging.current = false; } });
    fetchBankPage(body, 1, PAGE_SIZE).then(page => {
      if (!cancelled) setPages({ key, items: page.questions, total: page.total, page: 1, more: page.hasMore });
    }).catch(e => { if (!cancelled) setError(e.message); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [key, body, retry, shown]);
  const loadMore = async () => {
    if (!shown || paging.current || loading || pages?.key !== key || !pages.more || error) return;
    paging.current = true;
    setLoadingMore(true);
    const askedGeneration = generation.current;
    try {
      const next = await fetchBankPage(body, pages.page + 1, PAGE_SIZE);
      if (alive.current && liveKey.current === key && generation.current === askedGeneration) setPages(previous => previous?.key === key ? {
        key, items: addQuestions(previous.items, next.questions).list.slice(-200), total: next.total, page: previous.page + 1, more: next.hasMore,
      } : previous);
    } catch (e) { if (alive.current && liveKey.current === key && generation.current === askedGeneration) setError(e instanceof Error ? e.message : 'Could not load more.'); }
    finally { if (alive.current && liveKey.current === key && generation.current === askedGeneration) { paging.current = false; setLoadingMore(false); } }
  };
  const changeScope = (next: BankScope) => {
    onChange({ ...session, scope: next });
    setAdded(null);
    setAskKeep(null);
    setRandomDone(null);
    setShown(false);
    setMessage(null);
  };
  const toggle = (question: Question) => {
    const current = live.current.session;
    const questions = replacing ? replaceQuestion(current.questions, replacing, question) : current.questions.some(q => q._id === question._id)
      ? removeQuestion(current.questions, question._id)
      : addQuestions(current.questions, [question], current.questions.length + Math.max(0, MAX_SELECTED - live.current.totalSelected)).list;
    if (questions) {
      live.current = { session: { ...current, questions }, totalSelected: live.current.totalSelected + questions.length - current.questions.length };
      onChange({ ...current, questions });
    }
    if (replacing && questions) { setReplacing(null); setReview(true); }
  };
  /** Select random questions: asks first when some are already selected, otherwise picks the number typed. */
  const selectRandom = () => {
    if (randomBusy.current || randomWanted < 1) return;
    setAdded(null);
    if (session.questions.length) setAskKeep(randomWanted);
    else void random(randomWanted, 'keep');
  };
  /**
   * Makes this subject hold `wanted` questions at random from the filters:
   * - keep:    the questions already selected stay, and only the rest are picked (30 typed, 3 selected → 27 new)
   * - replace: the questions already selected go, and `wanted` new ones are picked
   */
  const random = async (wanted: number, mode: 'keep' | 'replace') => {
    if (randomBusy.current || wanted < 1) return;
    setAskKeep(null);
    const start = live.current.session.questions;
    const others = live.current.totalSelected - start.length;
    const room = Math.max(0, MAX_SELECTED - others);
    const count = Math.min(mode === 'replace' ? wanted : wanted - start.length, mode === 'replace' ? room : room - start.length);
    if (count < 1) {
      setAdded({ tone: 'warning', title: 'Nothing to add', text: mode === 'keep' && start.length >= wanted ? `${session.subject} already has ${start.length} questions selected, which is at least ${wanted}.` : `The selection already has ${MAX_SELECTED} questions.` });
      return;
    }
    randomBusy.current = true; setWorking(true); setError(null); setAdded(null); setAdding(count);
    try {
      const found = await fetchBankRandom(body, count, mode === 'replace' ? [] : start.map(q => q._id));
      if (!alive.current || liveKey.current !== key) return;
      const current = live.current.session;
      setMessage(null);
      if (mode === 'replace') {
        // Nothing found: the selection stays as it was rather than being emptied.
        if (!found.length) {
          haptic.warning();
          setAdded({ tone: 'warning', title: 'No questions found', text: 'No questions match these filters, so your selection is unchanged. Choose more chapters or topics, or another source.' });
          return;
        }
        // Exactly as many as asked for, even if the bank sends more.
        const list = addQuestions([], found, count).list;
        onChange({ ...current, questions: list });
        haptic.success();
        const n = `${list.length} question${list.length === 1 ? '' : 's'}`;
        if (list.length < wanted) setAdded({ tone: 'warning', title: `${n} selected`, text: `Only ${list.length} of ${wanted} matched these filters. Your earlier selection was replaced.` });
        else { setAdded(null); setRandomText(''); setRandomDone(list.length); }
        return;
      }
      const result = addQuestions(current.questions, found, current.questions.length + Math.min(count, Math.max(0, MAX_SELECTED - live.current.totalSelected)));
      onChange({ ...current, questions: result.list });
      const now = `${current.subject} now has ${result.list.length} question${result.list.length === 1 ? '' : 's'} selected.`;
      if (result.added) haptic.success();
      else haptic.warning();
      const n = `${result.added} question${result.added === 1 ? '' : 's'}`;
      if (!result.added) setAdded({ tone: 'warning', title: 'No questions added', text: 'No more questions match these filters. Choose more chapters or topics, or another source.' });
      else if (result.added < count) setAdded({ tone: 'warning', title: `${n} added`, text: `Only ${result.added} of ${count} matched these filters. ${now}` });
      else { setAdded(null); setRandomText(''); setRandomDone(result.list.length); }
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Could not choose questions.'); }
    finally { randomBusy.current = false; if (alive.current) { setWorking(false); setAdding(0); } }
  };
  const fresh = options.data?.key === listsKey ? options.data.data : null;
  // Keep a ref to the latest `fresh` data so chapter-selection callbacks
  // (changeScope → withChapters) always use the current topics list rather
  // than a stale render-time closure. Without this, switching sources and
  // immediately tapping a chapter chip ran withChapters against the previous
  // source's topic list (Issue 8).
  const liveData = useRef<typeof fresh>(null);
  useEffect(() => { liveData.current = fresh ?? null; }, [fresh]);
  // While other lists load (another source), the last ones stay, so no field disappears.
  const [kept, setKept] = useState<typeof fresh>(null);
  if (fresh && kept !== fresh) setKept(fresh);
  const data = fresh ?? kept;
  const topics = (data?.topics ?? []).filter(t => !scope.chapters.length || scope.chapters.some(c => c.toLowerCase() === t.chapter.toLowerCase()));
  // Nothing is chosen until the teacher picks: then every question counts (regular is the whole bank).
  const sources = scope.sources ?? (scope.source === 'pyq' ? ['pyq'] : []);
  const availableSources = sourceOptions(scope);
  const index = subjects.indexOf(session.subject);
  // A picked question shows the way it was picked, edits included.
  const pickedById = new Map(session.questions.map(q => [q._id, q]));
  const items = review ? session.questions : shown && pages?.key === key ? pages.items.map(q => pickedById.get(q._id) ?? q) : [];
  const selected = (q: Question) => session.questions.some(item => item._id === q._id);
  // Editing a picked question is always possible; an unpicked one is picked by the edit, so it needs room.
  const editBlocked = (q: Question) => working || (!selected(q) && totalSelected >= MAX_SELECTED);
  const cannotAdd = (q: Question) => working || (replacing ? selected(q) : !selected(q) && totalSelected >= MAX_SELECTED);
  const remove = (question: Question) => {
    const current = live.current.session;
    const at = current.questions.findIndex(q => q._id === question._id);
    if (at < 0) return;
    setRemoved({ question, index: at });
    toggle(question);
    setMessage('Question removed.');
  };
  const undo = () => {
    if (!removed) return;
    const current = live.current.session;
    if (current.questions.some(q => q._id === removed.question._id)) { setRemoved(null); return; }
    if (live.current.totalSelected >= MAX_SELECTED) { setMessage(`The selection already has ${MAX_SELECTED} questions.`); return; }
    const questions = [...current.questions];
    questions.splice(Math.min(removed.index, questions.length), 0, removed.question);
    onChange({ ...current, questions });
    setRemoved(null); setMessage('Question restored.');
  };
  const move = (from: number, to: number) => {
    const current = live.current.session;
    const questions = moveQuestion(current.questions, from, to);
    live.current = { ...live.current, session: { ...current, questions } };
    onChange({ ...current, questions });
  };
  // Saves an edit as this selection's own copy: in place if the question is picked, otherwise picked with the edit.
  const saveEdit = (edited: Question) => {
    const current = live.current.session;
    const at = current.questions.findIndex(q => q._id === edited._id);
    setEditing(null); setPreview(null); setReplacing(null);
    if (at < 0 && live.current.totalSelected >= MAX_SELECTED) { setMessage(`The selection already has ${MAX_SELECTED} questions, so this one was not added.`); return; }
    const questions = at >= 0 ? current.questions.map((q, i) => i === at ? edited : q) : [...current.questions, edited];
    live.current = { session: { ...current, questions }, totalSelected: live.current.totalSelected + questions.length - current.questions.length };
    onChange({ ...current, questions });
    setMessage(edited.edited ? 'Question edited for this paper only. The question bank is unchanged.' : null);
  };
  // The details sheet closes first and the editor opens once it has gone: two sheets don't present at the same moment on iOS.
  const editFromDetails = (question: Question) => {
    setPreview(null);
    setTimeout(() => { if (alive.current) setEditing(question); }, 400);
  };
  const runMenuAction = (action: QuestionAction) => {
    if (!menu) return;
    const question = menu.question;
    // Execute after the popup's removal has committed, including on Android.
    pendingAction.current = () => {
      if (action === 'details') setPreview(question);
      else if (action === 'edit') setEditing(question);
      else if (action === 'replace') { setReplacing(question._id); setReview(false); }
      else remove(question);
    };
    setMenu(null);
  };
  const compactButton = { minHeight: 48, paddingVertical: 8 };
  return <Modal visible animationType="slide" onRequestClose={() => { if (menu) setMenu(null); else if (reorder) setReorder(false); else onClose(); }}>
    <GestureHandlerRootView style={{ flex: 1 }}>
    <KeyboardSafeView>
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={{ color: palette.foreground, fontSize: 20, fontWeight: '700', flexShrink: 1 }}>{review ? 'Selected Questions' : 'Select Questions'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Subjects" onPress={onClose} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={{ ios: 'xmark', android: 'close' }} color={palette.foreground} size={20} />
          </Pressable>
        </View>
        <DropdownSelect label={`${index + 1} of ${subjects.length}`} options={subjects} selected={session.subject} onSelect={onSubject} required />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Text accessibilityLiveRegion="polite" style={{ color: palette.foreground, fontWeight: '600' }}>{session.questions.length} selected</Text>
          <Pressable accessibilityRole="button" onPress={() => { setReview(!review); setReplacing(null); setReorder(false); }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}>
            <Text style={{ color: palette.primaryInk, fontWeight: '600' }}>{review ? 'Browse Questions' : 'View Selected >'}</Text>
          </Pressable>
        </View>
      </View>
      {review ? <View style={{ paddingHorizontal: 12, paddingBottom: 8, gap: 4 }}>
        <Button label={reorder ? 'Done' : 'Reorder'} variant="secondary" style={compactButton}
          onPress={() => { setMenu(null); setReorder(!reorder); }} disabled={!reorder && (working || session.questions.length < 2)} />
        {reorder ? <Muted>Hold a handle and drag. Use accessibility actions to move up or down.</Muted> : null}
      </View> : null}
      {review && reorder ? <SelectedReorderList questions={session.questions} onMove={move} /> : <FlatList key={review ? 'selected' : 'bank'} data={items} keyExtractor={q => q._id} extraData={[session.questions, replacing, review, working]}
        initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: 12, gap: review ? 0 : 10 }} onEndReached={() => { if (!review) void loadMore(); }} onEndReachedThreshold={0.4}
        ListHeaderComponent={<View style={{ gap: 10, paddingBottom: 10 }}>
          {!replacing && (review || shown) ? <EditTip /> : null}
          {replacing ? <><Notice text="Select a checkbox to replace the question. Existing selections stay until then." /><Button label="Cancel Replacement" variant="secondary" style={compactButton} onPress={() => { setReplacing(null); setReview(true); }} /></> : null}
          {!review ? <>
            <MultiSelectDropdown label="Chapters / Topics" options={data?.chapters.map(c => c.name) ?? []} optionLabel={syllabusLabel} counts={Object.fromEntries((data?.chapters ?? []).map(c => [c.name, c.count]))} selected={scope.chapters} placeholder="All chapters" allWhenNone applyOnDone searchable showSelectedChips={false}
              onSelect={chapters => changeScope(withChapters(scope, chapters, liveData.current?.topics ?? []))} />
            {/* Always shown: its list follows the chapters picked. */}
            <MultiSelectDropdown label="Topics" options={[...new Set(topics.map(t => t.name))]} optionLabel={syllabusLabel} selected={scope.topics} placeholder="All topics" emptyText="These chapters have no topics" allWhenNone applyOnDone searchable showSelectedChips={false}
              sections={(data?.chapters ?? []).map(c => ({ title: c.name, options: topics.filter(t => t.chapter.toLowerCase() === c.name.toLowerCase()).map(t => t.name) })).filter(s => s.options.length)}
              onSelect={topics => changeScope({ ...scope, topics })} />
            <MultiSelectDropdown label="Question Sources" options={availableSources.map(s => s.label)}
              selected={availableSources.filter(s => sources.includes(s.value)).map(s => s.label)} placeholder="All questions" allWhenNone applyOnDone showSelectedChips={false}
              onSelect={values => {
                const next = availableSources.filter(s => values.includes(s.label)).map(s => s.value);
                // None picked: the whole bank (regular includes PYQs); PYQs alone narrows it.
                // Years belong to PYQs: they go when PYQs are no longer picked.
                changeScope({ ...scope, source: next.length === 1 ? next[0] : 'regular', sources: next, years: next.includes('pyq') ? scope.years : [] });
              }} />
            <MultiSelectDropdown label="Question level" options={LEVEL_OPTIONS.map(l => l.label)}
              selected={LEVEL_OPTIONS.filter(l => scope.levels?.includes(l.value)).map(l => l.label)} placeholder="All levels" allWhenNone applyOnDone showSelectedChips={false}
              onSelect={values => changeScope({ ...scope, levels: LEVEL_OPTIONS.filter(l => values.includes(l.label)).map(l => l.value) })} />
            {/* With PYQs picked, alone or with Regular: with Regular, the years narrow only the PYQs. */}
            {hasPyqSource(scope) ? <MultiSelectDropdown label="PYQ Years" options={data?.years.map(y => y.name) ?? []} selected={scope.years}
              placeholder="All years" allWhenNone applyOnDone showSelectedChips={false} onSelect={years => changeScope({ ...scope, years })} /> : null}
            {options.error ? <ErrorView message={options.error} onRetry={options.reload} /> : null}
            {!shown ? <>
              <Button label="Show questions" icon={{ ios: 'list.bullet.rectangle', android: 'list_alt' }} style={compactButton} onPress={() => { setMessage(null); setShown(true); }} />
              <Muted>Choose the chapters, topics, sources and level you want, then tap Show questions.</Muted>
            </> : <>
              <Muted>{pages?.key === key && !loading ? `${pages.total} question${pages.total === 1 ? '' : 's'} match your choices` : 'Finding questions…'}</Muted>
            {/* Add at random: the number and its button; adding (loading); and only when it fell short, what happened and a way back. */}
            {working && adding ? (
              <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Selecting ${adding} random questions`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card }}>
                <ActivityIndicator color={palette.primary} />
                <Text style={{ color: palette.foreground, fontSize: 14, fontWeight: '600' }}>Selecting {adding} random question{adding === 1 ? '' : 's'}…</Text>
              </View>
            ) : askKeep !== null ? (
              // Some are already selected: replace them all, or keep them and pick only the rest.
              <View accessibilityLiveRegion="polite" style={{ gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card }}>
                <Text style={{ color: palette.foreground, fontSize: 15, fontWeight: '700' }}>You already have {session.questions.length} selected</Text>
                <Text style={{ color: palette.mutedForeground, fontSize: 13, lineHeight: 19 }}>
                  Replace them with {askKeep} new random questions, or keep them and select {Math.max(0, askKeep - session.questions.length)} more at random to make {askKeep}.
                </Text>
                <Button label={`Replace selected · pick ${askKeep} new`} variant="secondary" icon={{ ios: 'arrow.triangle.2.circlepath', android: 'autorenew' }} style={compactButton}
                  onPress={() => void random(askKeep, 'replace')} />
                <Button label={askKeep > session.questions.length ? `Keep selected · add ${askKeep - session.questions.length} more` : `Keep selected · already ${session.questions.length}`}
                  icon={{ ios: 'plus.circle', android: 'add_circle' }} style={compactButton} disabled={askKeep <= session.questions.length}
                  onPress={() => void random(askKeep, 'keep')} />
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel random selection" hitSlop={8} onPress={() => setAskKeep(null)} style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
                  <Text style={{ color: palette.primaryInk, fontSize: 14, fontWeight: '600' }}>Cancel</Text>
                </Pressable>
              </View>
            ) : randomDone !== null && randomDone === session.questions.length ? (
              <View style={{ gap: 6 }}>
                <Notice tone="success" title={`${randomDone} question${randomDone === 1 ? '' : 's'} selected`} live />
                {/* Back to the number box, holding the number just used, to pick again (it asks Replace or Keep). */}
                <Pressable accessibilityRole="button" accessibilityLabel="Edit number of questions" hitSlop={8}
                  onPress={() => { setRandomText(String(randomDone)); setRandomDone(null); }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 }}>
                  <Icon name={{ ios: 'pencil', android: 'edit' }} color={palette.primaryInk} size={14} />
                  <Text style={{ color: palette.primaryInk, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' }}>Edit</Text>
                </Pressable>
              </View>
            ) : added ? (
              <View style={{ gap: 6 }}>
                <Notice tone={added.tone} title={added.title} text={added.text} live />
                <Pressable accessibilityRole="button" accessibilityLabel="Edit number of questions" hitSlop={8} onPress={() => setAdded(null)} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
                  <Text style={{ color: palette.primaryInk, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' }}>Edit number of questions</Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Field label="Number of questions" value={randomText} onChangeText={v => setRandomText(v.replace(/[^0-9]/g, '').slice(0, 3))} placeholder="e.g. 30" keyboardType="number-pad" maxLength={3} returnKeyType="done"
                  hint={Number(randomText) > roomForSubject ? `At most ${roomForSubject} for ${session.subject} (a test or paper can have ${MAX_SELECTED} questions in all).` : `How many ${session.subject} questions you want in total.`} />
                <Button label="Select random questions" variant="tonal" icon={{ ios: 'dice', android: 'casino' }} onPress={selectRandom} disabled={working || !!replacing || !randomWanted} style={compactButton} />
              </View>
            )}
            {randomDone !== null && randomDone === session.questions.length ? null : <Muted>Or tick questions below to select them yourself.</Muted>}
              {pages && pages.page > 10 ? <Button label="Back to First Page" variant="secondary" style={compactButton} onPress={() => { setPages(null); setRetry(n => n + 1); }} /> : null}
            </>}
          </> : null}
          {error ? <ErrorView message={error} onRetry={() => { setError(null); setRetry(n => n + 1); }} /> : null}
          {message ? <Notice text={message} /> : null}
          {removed ? <Button label="Undo Remove" variant="secondary" style={compactButton} onPress={undo} disabled={working} /> : null}
          {!review && loading && items.length ? <ActivityIndicator color={palette.primary} /> : null}
        </View>}
        ListEmptyComponent={!review && !shown ? undefined : loading ? (review ? undefined : <SkeletonCards count={3} lines={4} label="Loading questions" />) : !loading ? <Muted>{review ? 'No questions selected yet. Browse the questions and tick the ones you want, or add some at random.' : error ? '' : 'No questions match these filters.'}</Muted> : undefined}
        ListFooterComponent={loadingMore ? <ActivityIndicator color={palette.primary} /> : undefined}
        renderItem={({ item, index: at }) => review
          ? <SelectedQuestionRow question={item} index={at} onDetails={setPreview} onMenu={(question, anchor) => setMenu({ question, anchor })} onEdit={setEditing} editDisabled={editBlocked(item)} />
          : <SelectionCard question={item} picked={selected(item)} disabled={cannotAdd(item)} onToggle={toggle} onDetails={setPreview} onEdit={replacing ? undefined : setEditing} editDisabled={editBlocked(item)} />} />}
      {!reorder ? <View style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6, borderTopWidth: 1, borderTopColor: palette.border }}>
        {/* Done closes the question list; the picks are already kept. Another subject opens from its own button. */}
        <Button label="Done" style={compactButton} disabled={working} onPress={onClose} />
      </View> : null}
      <DetailSheet visible={!!preview} title="Question Details" onClose={() => setPreview(null)} footer={preview ? <View style={{ gap: 8 }}>
        <Button
          label={replacing ? 'Use as Replacement' : selected(preview) ? 'Remove Selection' : 'Add Selection'} disabled={cannotAdd(preview)}
          onPress={() => { if (selected(preview) && !replacing) remove(preview); else toggle(preview); setPreview(null); }} />
        {!replacing ? <Button label="Edit question" variant="secondary" icon={{ ios: 'pencil', android: 'edit' }} disabled={editBlocked(preview)} onPress={() => editFromDetails(preview)} /> : null}
      </View> : undefined}>
        {preview ? <View style={{ gap: 16 }}>
          <QuestionPreview question={preview} showAnswers />
          <Muted>{questionMeta(preview) || 'Source, chapter and topic unavailable.'}</Muted>
          {preview.explanation?.trim()
            ? <Explanation key={preview._id} text={preview.explanation} diagramUrls={preview.explanationDiagramUrls} source={preview.source} showAnswer={false} defaultCollapsed={false} />
            : preview.explanationDiagramUrls?.length ? <Diagrams urls={preview.explanationDiagramUrls} />
            : <Muted>Explanation / solution unavailable.</Muted>}
        </View> : null}
      </DetailSheet>
      {editing ? <QuestionEditor key={editing._id} question={editing} picked={selected(editing)} onSave={saveEdit} onClose={() => setEditing(null)} /> : null}
      {menu ? <QuestionActionMenu anchor={menu.anchor} disabled={working} actions={allowReplace ? ['details', 'edit', 'replace', 'remove'] : ['details', 'edit', 'remove']} onClose={() => setMenu(null)} onAction={runMenuAction} /> : null}
    </SafeAreaView>
    </KeyboardSafeView>
    </GestureHandlerRootView>
  </Modal>;
}
