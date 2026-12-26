// Mr. Owl's chats: every conversation a student has with him, newest first,
// kept on the phone (chat-store.ts reads and writes them). A chat starts with
// the student's first question and keeps everything said in it: his answers
// as they were given (snapshots, so an old chat reads the same later), and
// each explanation once it came, so it shows again without the internet.
//
// What's kept is bounded: the newest MAX_CHATS chats, MAX_TURNS turns in each,
// and BUDGET characters in all, well inside what the phone's storage reads
// back in one go. After RESUME_MS away, Mr. Owl opens on a new chat; the
// earlier ones stay in the list.
//
// Plain TypeScript with type-only imports, so it's tested on its own
// (tests/mr-owl.test.mjs); the time comes in as `now`.

import type { ExplainMode, Explanation } from '@/features/ai-learning/api';
import type { OwlOptionId, OwlReply, OwlTopic } from './insights';

/** Mr. Owl teaching a topic: mode is the one shown; saved, each mode's explanation once it came. */
export type ExplainTurn = { id: string; kind: 'explain'; area: OwlTopic; mode: ExplainMode; saved?: Partial<Record<ExplainMode, Explanation>> };

export type OwlTurn =
  /** What the student asked; option: which of the menu's questions it was. */
  | { id: string; kind: 'me'; text: string; option?: OwlOptionId }
  | { id: string; kind: 'reply'; reply: OwlReply }
  | ExplainTurn;

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
/** A turn as it's added: the chat gives it its id. */
export type NewTurn = WithoutId<OwlTurn>;

export interface OwlChat {
  id: string;
  /** The question it began with: its title and icon in the list (null if unknown). */
  topic: OwlOptionId | null;
  /** When it began, and when the student last asked something in it (ms). */
  createdAt: number;
  updatedAt: number;
  turns: OwlTurn[];
}

/** A student's chats, newest first, and how many study tips they've had (so tips go on in turn). */
export interface OwlChats {
  chats: OwlChat[];
  tips: number;
}

export const EMPTY: OwlChats = { chats: [], tips: 0 };
export const MAX_CHATS = 30;
export const MAX_TURNS = 40;
export const BUDGET = 500_000;
export const RESUME_MS = 60 * 60_000;
/** The saved form's version: anything else reads as no chats. */
const VERSION = 1;
const DAY = 86_400_000;
const MODES: readonly string[] = ['simpler', 'example', 'detailed'];

const newestFirst = (a: OwlChat, b: OwlChat) => b.updatedAt - a.updatedAt;

// Chats never change in place (each change makes a new one), so a chat's size is measured once.
const sizes = new WeakMap<OwlChat, number>();
function sizeOf(chat: OwlChat) {
  let size = sizes.get(chat);
  if (size === undefined) {
    size = JSON.stringify(chat).length;
    sizes.set(chat, size);
  }
  return size;
}

/**
 * Keeps what fits: the newest MAX_CHATS chats, while they fit in BUDGET (older ones go). The
 * newest chat always stays; if it's too big alone, its oldest turns go. Unchanged: the same state.
 */
export function fit(state: OwlChats): OwlChats {
  const kept: OwlChat[] = [];
  let room = BUDGET;
  for (const chat of state.chats.slice(0, MAX_CHATS)) {
    let c = chat;
    if (sizeOf(c) > room) {
      if (kept.length) break;
      while (sizeOf(c) > room && c.turns.length > 1) c = { ...c, turns: c.turns.slice(1) };
    }
    kept.push(c);
    room -= sizeOf(c);
  }
  const same = kept.length === state.chats.length && kept.every((c, i) => c === state.chats[i]);
  return same ? state : { ...state, chats: kept };
}

/**
 * Adds turns to a chat (it moves to the top), or starts one with them: chatId null, or a chat
 * that's gone. A long chat keeps its newest MAX_TURNS turns. Returns the new state, the chat's
 * id and the new turns' ids, made by `makeId`.
 */
export function addTurns(state: OwlChats, chatId: string | null, turns: NewTurn[], now: number, makeId: () => string): { state: OwlChats; chatId: string; ids: string[] } {
  const found = chatId === null ? undefined : state.chats.find((c) => c.id === chatId);
  const added = turns.map((t) => ({ ...t, id: makeId() }) as OwlTurn);
  let topic: OwlOptionId | null = found?.topic ?? null;
  for (const t of turns) if (!topic && t.kind === 'me' && t.option) topic = t.option;
  const chat: OwlChat = found
    ? { ...found, topic, updatedAt: now, turns: [...found.turns, ...added].slice(-MAX_TURNS) }
    : { id: makeId(), topic, createdAt: now, updatedAt: now, turns: added.slice(-MAX_TURNS) };
  const chats = [chat, ...state.chats.filter((c) => c !== found)].sort(newestFirst);
  return { state: fit({ ...state, chats }), chatId: chat.id, ids: added.map((t) => t.id) };
}

/** Changes one turn of a chat (not its place in the list). Nothing to change: the same state. */
function updateTurn(state: OwlChats, chatId: string, turnId: string, change: (turn: OwlTurn) => OwlTurn): OwlChats {
  const chat = state.chats.find((c) => c.id === chatId);
  const turn = chat?.turns.find((t) => t.id === turnId);
  if (!chat || !turn) return state;
  const next = change(turn);
  if (next === turn) return state;
  const changed: OwlChat = { ...chat, turns: chat.turns.map((t) => (t === turn ? next : t)) };
  return fit({ ...state, chats: state.chats.map((c) => (c === chat ? changed : c)) });
}

/** An explain turn shows another mode. */
export const setMode = (state: OwlChats, chatId: string, turnId: string, mode: ExplainMode) =>
  updateTurn(state, chatId, turnId, (t) => (t.kind === 'explain' && t.mode !== mode ? { ...t, mode } : t));

/** An explanation came: the explain turn keeps it, by mode. */
export const saveExplanation = (state: OwlChats, chatId: string, turnId: string, mode: ExplainMode, explanation: Explanation) =>
  updateTurn(state, chatId, turnId, (t) => (t.kind === 'explain' && t.saved?.[mode] !== explanation ? { ...t, saved: { ...t.saved, [mode]: explanation } } : t));

export const removeChat = (state: OwlChats, chatId: string): OwlChats =>
  state.chats.some((c) => c.id === chatId) ? { ...state, chats: state.chats.filter((c) => c.id !== chatId) } : state;

export const clearChats = (state: OwlChats): OwlChats => (state.chats.length ? { ...state, chats: [] } : state);

/** One more study tip given. */
export const countTip = (state: OwlChats): OwlChats => ({ ...state, tips: state.tips + 1 });

// ─── On the phone ──────────────────────────────────────────────────────────

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** A saved turn that can be shown: its kind, and what that kind shows. */
function isTurn(t: unknown): t is OwlTurn {
  if (!isRecord(t) || typeof t.id !== 'string') return false;
  if (t.kind === 'me') return typeof t.text === 'string';
  if (t.kind === 'reply') return isRecord(t.reply) && typeof t.reply.mood === 'string' && Array.isArray(t.reply.lines);
  if (t.kind === 'explain') return isRecord(t.area) && typeof t.area.key === 'string' && typeof t.area.title === 'string' && typeof t.mode === 'string' && MODES.includes(t.mode);
  return false;
}

function readChat(c: unknown): OwlChat | null {
  if (!isRecord(c) || typeof c.id !== 'string' || typeof c.createdAt !== 'number' || typeof c.updatedAt !== 'number' || !Array.isArray(c.turns)) return null;
  const turns = c.turns.filter(isTurn);
  if (!turns.length) return null;
  return { id: c.id, topic: typeof c.topic === 'string' ? (c.topic as OwlOptionId) : null, createdAt: c.createdAt, updatedAt: c.updatedAt, turns };
}

/** What's saved, as text for the phone's storage. */
export const encodeChats = (state: OwlChats) => JSON.stringify({ v: VERSION, chats: state.chats, tips: state.tips });

/** The saved chats, newest first. None if nothing's saved, or it can't be read (damaged, or another version). */
export function decodeChats(raw: string | null): OwlChats {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.v !== VERSION || !Array.isArray(data.chats)) return EMPTY;
    const seen = new Set<string>();
    const chats = data.chats
      .map(readChat)
      .filter((c): c is OwlChat => c !== null)
      .sort(newestFirst)
      .filter((c) => {
        // The same chat twice: the newer copy.
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });
    const tips = typeof data.tips === 'number' && Number.isInteger(data.tips) && data.tips >= 0 ? data.tips : 0;
    return fit({ chats, tips });
  } catch {
    return EMPTY;
  }
}

/** Chats made before the saved ones were read, with the saved ones (a chat in both: the one in memory). */
export function mergeChats(memory: OwlChats, saved: OwlChats): OwlChats {
  if (!memory.chats.length && !memory.tips) return saved;
  const ids = new Set(memory.chats.map((c) => c.id));
  return fit({ chats: [...memory.chats, ...saved.chats.filter((c) => !ids.has(c.id))].sort(newestFirst), tips: saved.tips + memory.tips });
}

// ─── Opening Mr. Owl ───────────────────────────────────────────────────────

/**
 * The chat Mr. Owl opens on (chatId null: a new one). Back within RESUME_MS of closing him: as the
 * student left him (asLeft: the chat they had open, or the list). After longer, or first after the
 * app starts: the newest chat if they asked something in it that recently; otherwise a new chat,
 * so each study session has its own (the earlier ones stay in the list).
 */
export function chatToOpen(state: OwlChats, current: string | null, closedAt: number | null, now: number): { chatId: string | null; asLeft: boolean } {
  if (closedAt !== null && now - closedAt < RESUME_MS) return { chatId: current !== null && state.chats.some((c) => c.id === current) ? current : null, asLeft: true };
  const newest = state.chats[0];
  return { chatId: newest && now - newest.updatedAt < RESUME_MS ? newest.id : null, asLeft: false };
}

// ─── The list ──────────────────────────────────────────────────────────────

const startOfDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
/** Calendar days from `at` to `now`: 0 today, 1 yesterday. */
const daysAgo = (at: number, now: number) => Math.round((startOfDay(now) - startOfDay(at)) / DAY);

export const SECTIONS = ['Today', 'Yesterday', 'Last 7 days', 'Earlier'] as const;
export type ChatSection = { title: (typeof SECTIONS)[number]; chats: OwlChat[] };

/** The chats under Today, Yesterday, Last 7 days and Earlier (by when they were last used), newest first in each. */
export function chatSections(chats: readonly OwlChat[], now: number): ChatSection[] {
  const sections: ChatSection[] = SECTIONS.map((title) => ({ title, chats: [] }));
  for (const chat of [...chats].sort(newestFirst)) {
    const d = daysAgo(chat.updatedAt, now);
    sections[d <= 0 ? 0 : d === 1 ? 1 : d < 7 ? 2 : 3].chats.push(chat);
  }
  return sections.filter((s) => s.chats.length);
}

/** When: "4:30 PM" today, "Yesterday", "Mon" in the last week, then "12 Dec" (with the year if it's another). */
export function chatTime(at: number, now: number): string {
  const d = new Date(at);
  const days = daysAgo(at, now);
  if (days <= 0) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  const year = new Date(now).getFullYear() === d.getFullYear() ? {} : { year: 'numeric' as const };
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...year });
}

const listed = (names: string[]) =>
  names.length < 2 ? names.join('') : names.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

/** The line under a chat's title: the topics he explained in it, else his last answer's first line, else the last question. */
export function chatSummary(chat: OwlChat): string {
  const seen = new Set<string>();
  const explained: string[] = [];
  for (const t of chat.turns) {
    if (t.kind !== 'explain' || seen.has(t.area.key)) continue;
    seen.add(t.area.key);
    explained.push(t.area.title);
  }
  if (explained.length) return `Explained ${listed(explained)}`;
  for (let i = chat.turns.length - 1; i >= 0; i--) {
    const t = chat.turns[i];
    if (t.kind === 'reply' && t.reply.lines[0]) return t.reply.lines[0];
  }
  for (let i = chat.turns.length - 1; i >= 0; i--) {
    const t = chat.turns[i];
    if (t.kind === 'me') return t.text;
  }
  return '';
}
