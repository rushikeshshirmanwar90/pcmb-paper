import type { Student } from './api';

export const resumeKey = (student: Student) => `learning.last.${student.synthetic ? 'demo' : 'personal'}.${student.studentId}.${student.examVersion}.${student.standard}`;
export function validResume(raw: string | null): string | null {
  try { const value = JSON.parse(raw || 'null'); return typeof value?.cell === 'string' && value.cell.length <= 2000 ? value.cell : null; }
  catch { return null; }
}
export function resolveArea<T extends { key: string }>(areas: T[], cell?: string | string[]): T | undefined {
  return typeof cell === 'string' ? areas.find(a => a.key === cell) : undefined;
}
