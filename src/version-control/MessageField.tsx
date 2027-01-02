import { useRef } from "react";
import type { KeyBinding, ScrollBarRenderable } from "@opentui/core";
import type { IndependentScrollEditor } from "../editor/IndependentScrollEditor";
import "../editor/IndependentScrollEditor";
import { useViewportSync } from "../editor/use-viewport-sync";
import { useModalStop } from "../shared/modal-focus";
import { textPointer } from "../shared/mouse-pointer";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { useEditHistory } from "../shared/use-edit-history";
import { COMMIT_FIELD_ID, useCommitStore } from "./commit-store";

const ROWS = 7;
const MIN_ROWS = 2;

const KEYS: KeyBinding[] = [
  { name: "return", action: "newline" },
  { name: "return", meta: true, action: "newline" },
  { name: "linefeed", action: "newline" },
];

/** The message of a commit, with any number of lines. Long ones wrap. */
export function MessageField() {
  const { text, restored, setText, stepHistory, clearRestored } = useCommitStore();
  const { ref, focused, focus } = useModalStop("message field", { startsFocused: true, fieldId: COMMIT_FIELD_ID, isMultiline: true });
  const textareaRef = useRef<IndependentScrollEditor | null>(null);
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  const { scrollVertical, scrollHorizontal } = useViewportSync(textareaRef, verticalBarRef, horizontalBarRef);
  const loadedPathRef = useRef<string | null>(COMMIT_FIELD_ID);
  // The element only takes its first text from here. Later ones come through `restored`.
  const firstTextRef = useRef(text);
  useEditHistory({
    textareaRef,
    loadedPathRef,
    isEmpty: false,
    content: text,
    restored,
    onContent: setText,
    onHistoryStep: stepHistory,
    onRestored: () => {
      textareaRef.current?.releaseViewport();
      clearRestored();
    },
  });
  const color = focused ? palette.text : palette.textDim;

  return (
    <box ref={ref} height={ROWS} minHeight={MIN_ROWS} flexShrink={1} backgroundColor={palette.field}>
      <ScrollArea
        verticalBarRef={verticalBarRef}
        horizontalBarRef={horizontalBarRef}
        focused={focused}
        surface={palette.field}
        onSelect={focus}
        onScrollVertical={scrollVertical}
        onScrollHorizontal={scrollHorizontal}
      >
        <box ref={textPointer} flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1} onMouseDown={focus}>
          <independent-scroll-editor
            id={COMMIT_FIELD_ID}
            ref={textareaRef}
            initialValue={firstTextRef.current}
            focused={focused}
            textColor={color}
            focusedTextColor={color}
            backgroundColor={palette.field}
            focusedBackgroundColor={palette.field}
            keyBindings={KEYS}
            placeholder="What did you change? Shift+Enter commits."
            placeholderColor={palette.muted}
            wrapMode="word"
            flexGrow={1}
            minHeight={0}
          />
        </box>
      </ScrollArea>
    </box>
  );
}
