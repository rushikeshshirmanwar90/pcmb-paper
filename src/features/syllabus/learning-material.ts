import type { SyllabusSection, SyllabusUnit } from '@/services/student-api';

// What the learning page tells a student about a unit, from GET
// /student/syllabus-unit. How a topic was matched to the textbook is internal:
// a student sees only where to read, and only when that place is confirmed.
// No section, page or count is ever filled in here.

export interface ReadingPointer {
  /** "NCERT Class 11 Physics · Chapter 3: Motion in a Plane". */
  book: string;
  /** "3.4 Addition and Subtraction of Vectors · pages 12–14": confirmed sections only, possibly none. */
  sections: string[];
}

const chapterLine = (c: { book: { class: string; subject: string }; chapter: { number: number; name: string } }) =>
  `NCERT Class ${c.book.class} ${c.book.subject} · Chapter ${c.chapter.number}: ${c.chapter.name}`;

const sectionLine = (s: SyllabusSection) =>
  `${s.section.number} ${s.section.name}${s.pages ? ` · ${s.pages.start === s.pages.end ? `page ${s.pages.start}` : `pages ${s.pages.start}–${s.pages.end}`}` : ''}`;

/** Where to read about this unit: confirmed sections, else a confirmed chapter, else nothing. */
export function readingPointer(unit: SyllabusUnit): ReadingPointer | null {
  const t = unit.textbook;
  if (unit.identity.status !== 'ok' || !t || t.status === 'ambiguous' || t.status === 'unmapped' || t.status === 'not-imported') return null;
  const verified = t.status === 'partial' ? [] : t.sections.filter((s) => s.status === 'verified');
  const chapters = t.chapters.filter((c) => c.status === 'verified');
  // Sections from more than one chapter can't share one book line; name none rather than guess.
  const books = new Set(verified.map((s) => chapterLine(s)));
  if (verified.length && books.size === 1) return { book: [...books][0], sections: verified.map(sectionLine) };
  return chapters.length === 1 ? { book: chapterLine(chapters[0]), sections: [] } : null;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "195 questions on this topic · 17 from past papers". */
export const questionLine = (all: number, pyqs: number) => `${plural(all, 'question')} on this topic${pyqs ? ` · ${pyqs} from past papers` : ''}`;
