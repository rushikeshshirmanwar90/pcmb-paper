// Synthetic practice only. Never sent to an assessment/performance endpoint.
export type SandboxQuestion = { id: string; answerType: string; correctAnswer?: string };
export type SandboxState = { index: number; drafts: Record<string, string | null>; checked: Record<string, boolean>; summary: boolean };
export const emptySandbox = (): SandboxState => ({ index: 0, drafts: {}, checked: {}, summary: false });
export function sandboxCorrect(q: SandboxQuestion, selected: string | null): boolean {
  const key = q.correctAnswer?.trim() || '';
  if (!key || !selected?.trim()) return false;
  if (q.answerType === 'Numerical') {
    const a = Number(selected.replace(/[,\s]/g, '')), b = Number(key.replace(/[,\s]/g, ''));
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.01);
  }
  return selected.trim().toUpperCase() === key.toUpperCase();
}
export function sandboxStep(state: SandboxState, questions: SandboxQuestion[], action: { type: 'select'; value: string | null } | { type: 'go'; index: number } | { type: 'check' | 'finish' | 'again' }): SandboxState {
  const q = questions[state.index];
  if (action.type === 'again') return emptySandbox();
  if (action.type === 'finish') return { ...state, summary: true };
  if (action.type === 'go') return { ...state, index: Math.max(0, Math.min(questions.length - 1, action.index)), summary: false };
  if (!q || Object.hasOwn(state.checked, q.id)) return state;
  if (action.type === 'select') return { ...state, drafts: { ...state.drafts, [q.id]: action.value } };
  if (!state.drafts[q.id]) return state;
  return { ...state, checked: { ...state.checked, [q.id]: sandboxCorrect(q, state.drafts[q.id]) } };
}
