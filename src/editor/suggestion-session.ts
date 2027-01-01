import { wordStart, type Suggestions } from "../language/suggestion";

/** From the question until the list closes. */
export interface Session {
  /** The text and the caret of the question. */
  text: string;
  caret: number;
  /** Whether the list may stay open without a word, such as behind a dot. */
  keepsEmptyWord: boolean;
  isManual: boolean;
  /** Missing until the answer is there. */
  answer?: Suggestions;
}

/** The characters after which there can be suggestions without a word. The language server decides by what is around them. */
export const TRIGGER_CHARACTERS = ".\"'`/@<# *";

/** Whether a letter that was just typed opens the list: at the end of a word, or as the first letter of one, but not in a number. */
export function opensSuggestions(text: string, caret: number): boolean {
  const from = wordStart(text, caret);
  if (from === caret || /^\d/.test(text.slice(from, caret))) return false;
  return caret - from === 1 || !/[\p{L}\p{N}_$]/u.test(text[caret] ?? "");
}

const NAME_PART = /^[\p{L}\p{N}_$-]*$/u;

/** Whether an edit only went on with the word that the suggestions are for, so that the same ones still count. */
export function isStillInWord({ text: asked, caret, keepsEmptyWord, answer }: Session, text: string, index: number): boolean {
  const from = answer?.from ?? wordStart(asked, caret);
  if (index < from || (index === from && !keepsEmptyWord)) return false;
  return text.startsWith(asked.slice(0, from)) && NAME_PART.test(text.slice(Math.min(caret, index), index));
}
