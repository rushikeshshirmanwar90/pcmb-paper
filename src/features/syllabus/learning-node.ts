import type { Href } from 'expo-router';
import type { SchoolStandard } from '@/constants/school';

// One selectable unit of the student's syllabus, and the ID that names it.
//
// The live syllabus is the question bank's taxonomy (papers/src/lib/syllabus.ts):
// subject → class → chapter → topic, as labels. It has no subtopic level and no
// official node IDs, so a node's ID is the AI Learning cell the backend already
// uses for the same unit (papers/src/lib/ai-learning/intelligence.mjs identity):
//
//   JSON [version, subject, class, chapter, topic, subtopic]
//
// It is app-owned, not an official syllabus ID. `version` is
// "unversioned:<program>" (evidence.mjs realStudent), so the JEE and NEET
// syllabuses never share an ID, and a future official version (e.g. JEE Main
// 2027) gets its own namespace instead of reusing these. The subtopic is always
// "" because the bank has none; an ID that names one is reported as unsupported
// rather than resolved to its topic. Names travel inside the ID only to find
// the unit again: two units are the same only if every part is equal.

export type NodeStandard = '11' | '12';

export interface LearningNode {
  /** App-owned syllabus version: "unversioned:<program>". */
  version: string;
  subject: string;
  standard: NodeStandard;
  chapter: string;
  /** "" for a chapter without named topics (the whole chapter is the unit). */
  topic: string;
  /** Always "" today: the question bank has no subtopic level. */
  subtopic: string;
}

/** Version prefix of the live, bank-derived syllabus. Official versions would use their own. */
export const BANK_VERSION_PREFIX = 'unversioned:';
/** Longer IDs are never produced here; same bound as the AI Learning resume bookmark. */
const MAX_ID_LENGTH = 2000;

/** The syllabus version of the signed-in student; mirrors realStudent() on the server. */
export const syllabusVersionOf = (user: { program?: string | null; track?: string | null }) =>
  `${BANK_VERSION_PREFIX}${user.program || user.track || 'unknown'}`;

/** "11th" or "11" → "11"; null for anything else. */
export const nodeStandard = (value: string): NodeStandard | null =>
  value === '11th' || value === '11' ? '11' : value === '12th' || value === '12' ? '12' : null;

/** The class as the rest of the app writes it ("11th"). */
export const schoolStandard = (standard: NodeStandard) => `${standard}th` as SchoolStandard;

/** The node for a roadmap row. Null when the row's class isn't 11th or 12th. */
export function roadmapNode(version: string, subject: string, row: { standard: string; chapter: string }, topic: string): LearningNode | null {
  const standard = nodeStandard(row.standard);
  return standard ? { version, subject, standard, chapter: row.chapter, topic, subtopic: '' } : null;
}

export const nodeId = (n: LearningNode) => JSON.stringify([n.version, n.subject, n.standard, n.chapter, n.topic, n.subtopic]);

/**
 * The Learn page id of what a practice session is on, sent with each answer for Learn & check: the AI study plan's
 * cell when it opened the session, else the topic's own id (the same one the Learn page explains).
 * null for a whole chapter or a class the Learn page doesn't cover.
 */
export function checkCellOf(
  node: { subject: string; standard: string; chapter: string; topic?: string | null; learningCell?: string },
  user: { program?: string | null; track?: string | null }
): string | null {
  if (node.learningCell) return node.learningCell;
  if (!node.topic) return null;
  const learning = roadmapNode(syllabusVersionOf(user), node.subject, { standard: node.standard, chapter: node.chapter }, node.topic);
  return learning ? nodeId(learning) : null;
}

/** What the screen shows: the topic, or the chapter when the whole chapter is the unit. */
export const nodeTitle = (n: LearningNode) => n.topic || n.chapter;

export type ParsedNode = { ok: true; node: LearningNode } | { ok: false; reason: 'invalid' | 'unsupported' };

/**
 * Reads an ID from a link. `invalid`: not an ID at all. `unsupported`: a
 * well-formed ID this syllabus can't resolve (a named subtopic, or another
 * kind of syllabus version) — never resolved to a nearby unit instead.
 */
export function parseNodeId(raw: unknown): ParsedNode {
  if (typeof raw !== 'string' || !raw || raw.length > MAX_ID_LENGTH) return { ok: false, reason: 'invalid' };
  let parts: unknown;
  try {
    parts = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!Array.isArray(parts) || parts.length !== 6 || !parts.every((p) => typeof p === 'string')) return { ok: false, reason: 'invalid' };
  const [version, subject, standard, chapter, topic, subtopic] = parts as string[];
  if (!version || !subject || !chapter.trim() || (standard !== '11' && standard !== '12')) return { ok: false, reason: 'invalid' };
  if (!version.startsWith(BANK_VERSION_PREFIX) || subtopic) return { ok: false, reason: 'unsupported' };
  return { ok: true, node: { version, subject, standard, chapter, topic, subtopic } };
}

/** Whether the node belongs to this student's syllabus: same version, one of their subjects. */
export function nodeScope(node: LearningNode, student: { version: string; subjects: readonly string[] }): 'ok' | 'other-version' | 'other-subject' {
  if (node.version !== student.version) return 'other-version';
  return student.subjects.includes(node.subject) ? 'ok' : 'other-subject';
}

/**
 * The node's chapter and topic in the subject's roadmap: same class, same
 * chapter label, same topic label, exactly once. Anything else (gone from the
 * bank, renamed, or two chapters that read alike) is null, never a near match.
 */
export function findNode<C extends { standard: string; chapter: string; topics: { topic: string }[] }>(chapters: C[], node: LearningNode): { chapter: C; topic: C['topics'][number] } | null {
  const inChapter = chapters.filter((c) => nodeStandard(c.standard) === node.standard && c.chapter === node.chapter);
  if (inChapter.length !== 1) return null;
  const topics = inChapter[0].topics.filter((t) => t.topic === node.topic);
  return topics.length === 1 ? { chapter: inChapter[0], topic: topics[0] } : null;
}

/** The learning screen for a node: /syllabus/learn?id=… */
export const learnHref = (node: LearningNode): Href => `/syllabus/learn?id=${encodeURIComponent(nodeId(node))}` as Href;
