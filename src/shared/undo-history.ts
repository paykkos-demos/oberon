export interface CaretPosition {
  row: number;
  col: number;
}

/** A text after undo or redo, which its text element does not show yet. */
export interface RestoredText {
  /** The path of a tab, or the name of a field. */
  path: string;
  caret: CaretPosition;
}

/** Where the caret was around an edit. */
export interface EditCarets {
  before: CaretPosition;
  after: CaretPosition;
  /** The caret after the edit, as an index in the new text. */
  index: number;
}

type EditKind = "typing" | "backspace" | "delete" | "other";

/** One step of undo: at `start`, `removed` was replaced by `inserted`. */
interface TextEdit {
  kind: EditKind;
  start: number;
  removed: string;
  inserted: string;
  before: CaretPosition;
  after: CaretPosition;
}

export interface UndoHistory {
  undo: readonly TextEdit[];
  redo: readonly TextEdit[];
  /** Whether the next edit may join the last step. */
  isOpen: boolean;
}

export type HistoryStep = "undo" | "redo";

export const NO_HISTORY: UndoHistory = { undo: [], redo: [], isOpen: false };

/** The part that differs. It ends at `caret` at the earliest, which tells apart places like the letters in "aaa". */
export function changedPart(old: string, text: string, caret = 0): { start: number; oldEnd: number; end: number } {
  const shorter = Math.min(old.length, text.length);
  const maxSuffix = Math.min(shorter, text.length - caret);
  let suffix = 0;
  while (suffix < maxSuffix && old[old.length - 1 - suffix] === text[text.length - 1 - suffix]) suffix++;
  let start = 0;
  while (start < shorter - suffix && old[start] === text[start]) start++;
  return { start, oldEnd: old.length - suffix, end: text.length - suffix };
}

const isOneCharacter = (text: string) => text.length > 0 && [...text].length === 1;

function kindOf(removed: string, inserted: string, start: number, index: number, moved: boolean): EditKind {
  if (inserted !== "") return isOneCharacter(inserted) && index === start + inserted.length ? "typing" : "other";
  if (!isOneCharacter(removed)) return "other";
  return moved ? "backspace" : "delete";
}

const isSame = (a: CaretPosition, b: CaretPosition) => a.row === b.row && a.col === b.col;

/** The two edits as one step, or null if they stay apart. Like in VS Code, a step of typing ends before a space. */
function join(last: TextEdit, next: TextEdit): TextEdit | null {
  if (last.kind !== next.kind || !isSame(last.after, next.before)) return null;
  const joined = { ...last, after: next.after };
  switch (next.kind) {
    case "typing": {
      const startsNewWord = /\s/.test(next.inserted) && !/\s$/.test(last.inserted);
      if (next.removed !== "" || next.inserted === "\n" || startsNewWord) return null;
      return { ...joined, inserted: last.inserted + next.inserted };
    }
    case "backspace":
      return { ...joined, start: next.start, removed: next.removed + last.removed };
    case "delete":
      return { ...joined, removed: last.removed + next.removed };
    default:
      return null;
  }
}

/** Adds the edit that turned `old` into `text`. There is nothing to redo after it. */
export function recordEdit(history: UndoHistory, old: string, text: string, carets: EditCarets): UndoHistory {
  const { before, after, index } = carets;
  const { start, oldEnd, end } = changedPart(old, text, index);
  const removed = old.slice(start, oldEnd);
  const inserted = text.slice(start, end);
  const kind = kindOf(removed, inserted, start, index, !isSame(before, after));
  const edit: TextEdit = { kind, start, removed, inserted, before, after };
  const last = history.isOpen ? history.undo.at(-1) : undefined;
  const joined = last && join(last, edit);
  return { undo: joined ? [...history.undo.slice(0, -1), joined] : [...history.undo, edit], redo: [], isOpen: true };
}

/** Goes one step back or forward, or returns null if there is none. */
export function takeStep(
  history: UndoHistory,
  step: HistoryStep,
  text: string,
): { history: UndoHistory; text: string; caret: CaretPosition } | null {
  const edit = history[step].at(-1);
  if (!edit) return null;
  const isUndo = step === "undo";
  const [from, to] = isUndo ? [edit.inserted, edit.removed] : [edit.removed, edit.inserted];
  const rest = history[step].slice(0, -1);
  return {
    history: isUndo
      ? { undo: rest, redo: [...history.redo, edit], isOpen: false }
      : { undo: [...history.undo, edit], redo: rest, isOpen: false },
    text: text.slice(0, edit.start) + to + text.slice(edit.start + from.length),
    caret: isUndo ? edit.before : edit.after,
  };
}
