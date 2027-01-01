import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { KeyEvent } from "@opentui/core";
import type { FindSuggestions, Suggestion } from "../language/suggestion";
import { wrapHighlight } from "../menus/highlight";
import type { EditCarets } from "../shared/undo-history";
import { useLatest } from "../shared/use-latest";
import { caretIndex } from "./apply-suggestion";
import { indentDirectionForKey } from "./indent-keys";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { rankSuggestions } from "./rank-suggestions";
import { isSuggestKey, listCommandForKey } from "./suggestion-keys";
import { isStillInWord, opensSuggestions, TRIGGER_CHARACTERS, type Session } from "./suggestion-session";
import { PAGE_ROWS, type ShownSuggestions } from "./SuggestionList";
import { useInsertSuggestion } from "./use-insert-suggestion";

interface SuggestionsOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  path: string | null;
  /** Whether the text gets the keys, and nothing covers it. */
  isActive: boolean;
  findSuggestions: FindSuggestions;
}

/** The list of suggestions at the caret: when it opens and closes, its keys, and accepting an entry. */
export function useSuggestions(options: SuggestionsOptions) {
  const { textareaRef, path, isActive } = options;
  const isEmpty = path === null;
  const latest = useLatest(options);
  const sessionRef = useRef<Session | null>(null);
  const caretRef = useRef(0);
  const { isAcceptingRef, prepare, insert } = useInsertSuggestion(textareaRef, path);
  // The keys need the list at once, before it is drawn.
  const shownRef = useRef<ShownSuggestions | null>(null);
  const [shown, setShown] = useState<ShownSuggestions | null>(null);

  const show = useCallback((next: ShownSuggestions | null) => {
    shownRef.current = next;
    setShown(next);
    const highlighted = next?.items[next.index];
    if (highlighted && sessionRef.current) prepare(highlighted, sessionRef.current);
  }, [prepare]);

  const close = useCallback(() => {
    sessionRef.current = null;
    if (shownRef.current) show(null);
  }, [show]);

  const update = useCallback(() => {
    const session = sessionRef.current;
    const textarea = textareaRef.current;
    if (!session?.answer || !textarea) return;
    const { items, from } = session.answer;
    const ranked = rankSuggestions(items, textarea.plainText, caretRef.current);
    if (ranked.length > 0 || (session.isManual && !shownRef.current)) show({ items: ranked, index: 0, from });
    else close();
  }, [close, show, textareaRef]);

  const open = useCallback(async (reason: { trigger?: string; isManual: boolean }) => {
    const textarea = textareaRef.current;
    const { path: asked, findSuggestions, isActive: canOpen } = latest.current;
    if (!textarea || asked === null || !canOpen) return;
    const caret = caretIndex(textarea);
    caretRef.current = caret;
    const { trigger, isManual } = reason;
    const session: Session = { text: textarea.plainText, caret, keepsEmptyWord: isManual || trigger !== undefined, isManual };
    sessionRef.current = session;
    const answer = await findSuggestions(asked, caret, reason);
    if (sessionRef.current !== session) return;
    if (!answer) return close();
    session.answer = answer;
    update();
  }, [close, latest, textareaRef, update]);

  const onEdit = (text: string, { before, after, index }: EditCarets) => {
    if (isAcceptingRef.current) return;
    caretRef.current = index;
    const session = sessionRef.current;
    const isTyping = before.row === after.row && after.col - before.col === 1;
    const typed = isTyping ? text[index - 1] : "";
    if (session) {
      const isSameWord = isStillInWord(session, text, index);
      if (isSameWord && !(session.answer?.isIncomplete && typed !== "")) return update();
      if (!isSameWord) close();
    }
    if (typed === "") return;
    if (TRIGGER_CHARACTERS.includes(typed)) {
      close();
      void open({ trigger: typed, isManual: false });
    } else if (opensSuggestions(text, index)) void open({ isManual: false });
  };

  const accept = useCallback((suggestion: Suggestion) => {
    const session = sessionRef.current;
    close();
    if (session) insert(suggestion, session);
  }, [close, insert]);

  const onKey = useCallback((key: KeyEvent): boolean => {
    if (!latest.current.isActive) return false;
    if (isSuggestKey(key)) {
      close();
      void open({ isManual: true });
      return true;
    }
    const command = listCommandForKey(key);
    const list = shownRef.current;
    // Shift+Tab waits until the list is closed.
    if (list && list.items.length > 0 && indentDirectionForKey(key) === "out") return true;
    if (command === null) return false;
    if (command === "close") {
      close();
      return list !== null;
    }
    const textarea = textareaRef.current;
    if (!list || list.items.length === 0 || !textarea) return false;
    const { items, index } = list;
    const last = items.length - 1;
    if (command === "up") show({ ...list, index: wrapHighlight(index - 1, items.length) });
    else if (command === "down") show({ ...list, index: wrapHighlight(index + 1, items.length) });
    else if (command === "pageUp") show({ ...list, index: Math.max(0, index - PAGE_ROWS) });
    else if (command === "pageDown") show({ ...list, index: Math.min(last, index + PAGE_ROWS) });
    else {
      const { from, insertText, importFrom } = items[index];
      // Like in VS Code, Enter still makes a new line behind a word that is complete.
      const isComplete = textarea.plainText.slice(from, caretIndex(textarea)) === insertText && !importFrom;
      if (command === "enter" && isComplete) {
        close();
        return false;
      }
      accept(items[index]);
    }
    return true;
  }, [accept, close, latest, open, show, textareaRef]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (isEmpty || !textarea) return;
    textarea.onKeyBefore = onKey;
    textarea.onKeyAfter = () => {
      if (sessionRef.current && caretIndex(textarea) !== caretRef.current) close();
    };
  }, [close, isEmpty, onKey, textareaRef]);

  useEffect(() => close, [close, isActive, path]);

  const highlight = (index: number) => {
    if (shownRef.current && shownRef.current.index !== index) show({ ...shownRef.current, index });
  };

  return { shown, onEdit, close, accept, highlight };
}
