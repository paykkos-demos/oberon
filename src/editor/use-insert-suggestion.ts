import { useCallback, useRef, type RefObject } from "react";
import type { Suggestion, TextEdit } from "../language/suggestion";
import { useLatest } from "../shared/use-latest";
import { applyEdits, caretIndex, moveEdit } from "./apply-suggestion";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import type { Session } from "./suggestion-session";

/** Puts an accepted suggestion into the text, together with its imports. */
export function useInsertSuggestion(textareaRef: RefObject<IndependentScrollEditor | null>, path: string | null) {
  const pathRef = useLatest(path);
  /** Whether the text changes because of a suggestion, and not because of a key. */
  const isAcceptingRef = useRef(false);
  const importsRef = useRef(new WeakMap<Suggestion, TextEdit[]>());

  /** Asks for the imports of the highlighted entry early, so that they and the name are one step of undo. */
  const prepare = useCallback((suggestion: Suggestion, { answer }: Session) => {
    if (suggestion.importFrom === undefined || !answer || importsRef.current.has(suggestion)) return;
    void answer.findImports(suggestion).then((edits) => importsRef.current.set(suggestion, edits));
  }, []);

  const insert = useCallback((suggestion: Suggestion, session: Session) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const acceptedIn = pathRef.current;
    const apply = (imports: TextEdit[], word: TextEdit[]) => {
      const text = textarea.plainText;
      const edits = [...imports.flatMap((edit) => moveEdit(edit, session.text, text) ?? []), ...word];
      if (edits.length === 0) return;
      isAcceptingRef.current = true;
      try {
        applyEdits(textarea, edits);
      } finally {
        isAcceptingRef.current = false;
      }
    };
    const imports = importsRef.current.get(suggestion);
    apply(imports ?? [], [{ start: suggestion.from, end: caretIndex(textarea), text: suggestion.insertText }]);
    if (imports || suggestion.importFrom === undefined) return;
    // Accepted before the server has answered, so the import comes a moment later.
    void session.answer?.findImports(suggestion).then((edits) => {
      if (!textarea.isDestroyed && pathRef.current === acceptedIn) apply(edits, []);
    });
  }, [pathRef, textareaRef]);

  return { isAcceptingRef, prepare, insert };
}
