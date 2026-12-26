import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import type { ExplainMode } from '@/features/ai-learning/api';
import {
  EMPTY,
  addTurns as addTo,
  chatToOpen as pickChat,
  clearChats,
  countTip,
  decodeChats,
  encodeChats,
  mergeChats,
  removeChat,
  saveExplanation,
  setMode as setModeIn,
  type NewTurn,
  type OwlChat,
  type OwlChats,
} from './chats';
import { askExplanation } from './explanations';

// Each student's chats with Mr. Owl (chats.ts), on this phone: read once from
// AsyncStorage (one entry per student, as practice drafts are), kept here
// while the app runs, and written back after each change, one write after
// another so an older one never lands last. Another student signing in on
// the phone never sees them: they're read by the signed-in student's id.

/** ready: read from the phone (until then there are none to show). */
export type ChatsSnapshot = { ready: boolean; chats: readonly OwlChat[] };

type Entry = {
  data: OwlChats;
  snapshot: ChatsSnapshot;
  /** The read from the phone, under way or done. */
  loading: Promise<void> | null;
  loaded: boolean;
  /** False if the phone's copy couldn't be read: then it's never written over. */
  writable: boolean;
  /** The writes, one after another; queued: one is waiting, and it writes the latest. */
  writing: Promise<void>;
  queued: boolean;
  /** When the student last closed Mr. Owl in this app session. */
  closedAt: number | null;
};

const NOT_READY: ChatsSnapshot = { ready: false, chats: [] };
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

/** Where a student's chats are kept on the phone. */
export const chatsKey = (owner: string) => `mrOwl.chats.${owner}`;

let made = 0;
/** Ids for chats and turns: the time, and a count for those made in the same millisecond. */
const newId = () => `${Date.now().toString(36)}-${(++made).toString(36)}`;

function entryOf(owner: string): Entry {
  let e = entries.get(owner);
  if (!e) {
    e = { data: EMPTY, snapshot: NOT_READY, loading: null, loaded: false, writable: false, writing: Promise.resolve(), queued: false, closedAt: null };
    entries.set(owner, e);
  }
  return e;
}

function publish(e: Entry) {
  e.snapshot = { ready: e.loaded, chats: e.data.chats };
  listeners.forEach((l) => l());
}

function save(owner: string, e: Entry) {
  if (!e.loaded || !e.writable || e.queued) return;
  e.queued = true;
  e.writing = e.writing.then(async () => {
    e.queued = false;
    try {
      await AsyncStorage.setItem(chatsKey(owner), encodeChats(e.data));
    } catch {
      // Not kept on the phone: the chats stay until the app closes.
    }
  });
}

function change(owner: string, next: (data: OwlChats) => OwlChats) {
  const e = entryOf(owner);
  const data = next(e.data);
  if (data === e.data) return;
  e.data = data;
  publish(e);
  save(owner, e);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reads a student's chats from the phone, once. Chats started before it's done are kept with them. */
export function loadChats(owner: string): Promise<void> {
  const e = entryOf(owner);
  e.loading ??= AsyncStorage.getItem(chatsKey(owner))
    .then(
      (raw) => {
        e.writable = true;
        return decodeChats(raw);
      },
      () => EMPTY,
    )
    .then((saved) => {
      const early = e.data !== EMPTY;
      e.data = mergeChats(e.data, saved);
      e.loaded = true;
      publish(e);
      if (early) save(owner, e);
    });
  return e.loading;
}

/** A student's chats, newest first; the first use reads them from the phone. */
export function useChats(owner: string): ChatsSnapshot {
  useEffect(() => {
    void loadChats(owner);
  }, [owner]);
  const read = () => entries.get(owner)?.snapshot ?? NOT_READY;
  return useSyncExternalStore(subscribe, read, read);
}

/** Adds turns to a chat, or starts a new one with them (chatId null, or a chat since deleted). */
export function addTurns(owner: string, chatId: string | null, turns: NewTurn[]): { chatId: string; ids: string[] } {
  let out: { chatId: string; ids: string[] } = { chatId: chatId ?? '', ids: [] };
  change(owner, (data) => {
    const r = addTo(data, chatId, turns, Date.now(), newId);
    out = { chatId: r.chatId, ids: r.ids };
    return r.state;
  });
  return out;
}

/** An explain turn shows another mode (kept with the chat). */
export function setMode(owner: string, chatId: string, turnId: string, mode: ExplainMode) {
  change(owner, (data) => setModeIn(data, chatId, turnId, mode));
}

/**
 * Has Mr. Owl explain a topic in a chat's explain turn: asked for now (or shared with the same
 * request from another chat), and kept in the turn once it comes, even if Mr. Owl was closed.
 */
export function explainIn(owner: string, chatId: string, turnId: string, cell: string, mode: ExplainMode) {
  void askExplanation(owner, cell, mode).then((explanation) => {
    if (explanation) change(owner, (data) => saveExplanation(data, chatId, turnId, mode, explanation));
  });
}

export function deleteChat(owner: string, chatId: string) {
  change(owner, (data) => removeChat(data, chatId));
}

export function deleteAllChats(owner: string) {
  change(owner, clearChats);
}

/** Which study tip to give: they go on in turn, across chats and launches. */
export function nextTip(owner: string): number {
  const n = entryOf(owner).data.tips;
  change(owner, countTip);
  return n;
}

/** The student closed Mr. Owl (chatToOpen counts from now). */
export function noteClosed(owner: string) {
  entryOf(owner).closedAt = Date.now();
}

/** The chat to open Mr. Owl on (null: a new one), and whether he opens as he was left (chats.ts chatToOpen). */
export function chatToOpen(owner: string, current: string | null): { chatId: string | null; asLeft: boolean } {
  const e = entryOf(owner);
  return pickChat(e.data, current, e.closedAt, Date.now());
}

/** The time now: taken as the chats show, for "4:30 PM" and "Yesterday" beside them. */
export const clockNow = () => Date.now();

/** Done once every write so far has finished. */
export const whenSaved = (owner: string) => entryOf(owner).writing;
