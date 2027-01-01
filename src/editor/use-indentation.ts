import { useEffect, type RefObject } from "react";
import { useLatest } from "../shared/use-latest";
import type { EditorTab } from "./editor-tab";
import { indentDirectionForKey } from "./indent-keys";
import { indentText } from "./indent-text";
import { indentStyleOf } from "./indentation";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { alignClosing, insertLine, isNewLineKey } from "./insert-line";

interface IndentationOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  tab: EditorTab | undefined;
  onIndented: () => void;
}

/** Indents with Tab, Shift+Tab and Enter, unless the list of suggestions has used the key, and aligns the ends of blocks. */
export function useIndentation(options: IndentationOptions): void {
  const { textareaRef, tab } = options;
  const isEmpty = tab === undefined;
  const latest = useLatest(options);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (isEmpty || !textarea) return;
    textarea.onIndentKey = (key) => {
      const { tab } = latest.current;
      if (!tab) return false;
      const { filetype } = tab;
      const direction = indentDirectionForKey(key);
      if (!direction && !isNewLineKey(key)) {
        // The character itself is typed as usual.
        if (!key.ctrl && !key.meta && !key.super) alignClosing(textarea, key.sequence, filetype);
        return false;
      }
      // From the saved text, because one line that was just indented can make a short file look different.
      const style = indentStyleOf(tab.disk?.text ?? "", filetype);
      if (direction) indentText(textarea, direction, style);
      else insertLine(textarea, filetype, style);
      latest.current.onIndented();
      return true;
    };
  }, [isEmpty, latest, textareaRef]);
}
