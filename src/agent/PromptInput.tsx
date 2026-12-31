import { useEffect, useRef } from "react";
import type { KeyBinding, ScrollBarRenderable } from "@opentui/core";
import type { IndependentScrollEditor } from "../editor/IndependentScrollEditor";
import "../editor/IndependentScrollEditor";
import { useViewportSync } from "../editor/use-viewport-sync";
import { Button } from "../shared/Button";
import { textPointer } from "../shared/mouse-pointer";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { useEditHistory } from "../shared/use-edit-history";
import { WorkingLight } from "../shared/WorkingLight";
import { AGENT_INPUT_ID } from "./element-ids";
import { PROMPT_PATH, usePromptStore } from "./prompt-store";
import { useShiftHeld } from "./use-shift-held";

const PLACEHOLDER = 'Ask anything… "What is the tech stack of this project?"';

const QUESTION_PLACEHOLDER = "Type your answer…";

/** Both labels have four letters. */
const BUTTON_WIDTH = 12;

const KEYS: KeyBinding[] = [
  { name: "return", action: "newline" },
  { name: "return", shift: true, action: "submit" },
  { name: "return", meta: true, action: "newline" },
  { name: "linefeed", action: "newline" },
];

interface PromptInputProps {
  focused: boolean;
  isConnected: boolean;
  isRunning: boolean;
  /** Whether the agent is busy, and does not wait for the user. */
  isWorking: boolean;
  /** Whether the text answers a question of the agent. */
  isAsked: boolean;
  /** Returns whether the text was used. If not, it stays. */
  onSubmit: (text: string) => boolean;
  onStop: () => void;
  onSelect: () => void;
}

/** Plain text of any length and the button that sends it. Long lines wrap, so it only scrolls up and down. */
export function PromptInput(props: PromptInputProps) {
  const { focused, isConnected, isRunning, isWorking, isAsked, onSubmit, onStop, onSelect } = props;
  const { text, restored, setText, stepHistory, clearRestored, reset } = usePromptStore();
  const isEmpty = text.trim() === "";
  // Shift+Enter presses the button, so Shift shows which one that is.
  const isShiftHeld = useShiftHeld(focused);
  const textareaRef = useRef<IndependentScrollEditor | null>(null);
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  const { scrollVertical, scrollHorizontal } = useViewportSync(textareaRef, verticalBarRef, horizontalBarRef);
  const loadedPathRef = useRef<string | null>(PROMPT_PATH);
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
  // The text element ends with this component, and its text with it.
  useEffect(() => reset, [reset]);
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const color = focused ? palette.text : palette.textDim;

  const submit = () => {
    const textarea = textareaRef.current;
    if (!textarea || !onSubmit(textarea.plainText)) return;
    textarea.clear();
    reset();
  };
  const isStop = isRunning && !isAsked;
  /** What the button does, also with Shift+Enter. */
  const press = isStop ? onStop : submit;

  return (
    <box flexDirection="row" flexGrow={1} minHeight={0}>
      <ScrollArea
        verticalBarRef={verticalBarRef}
        horizontalBarRef={horizontalBarRef}
        focused={focused}
        surface={surface}
        onSelect={onSelect}
        onScrollVertical={scrollVertical}
        onScrollHorizontal={scrollHorizontal}
      >
        <box ref={textPointer} flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
          <independent-scroll-editor
            id={AGENT_INPUT_ID}
            ref={textareaRef}
            focused={focused}
            textColor={color}
            focusedTextColor={color}
            backgroundColor={surface}
            focusedBackgroundColor={surface}
            keyBindings={KEYS}
            onSubmit={press}
            placeholder={isAsked ? QUESTION_PLACEHOLDER : PLACEHOLDER}
            placeholderColor={palette.muted}
            wrapMode="word"
            flexGrow={1}
            minHeight={0}
          />
        </box>
      </ScrollArea>
      <box flexShrink={0} justifyContent="flex-end" paddingX={1}>
        {isWorking && <WorkingLight count={BUTTON_WIDTH} surface={surface} />}
        <Button
          label={isStop ? "Stop" : "Send"}
          surface={surface}
          focused={isShiftHeld}
          disabled={!isStop && (!isConnected || isEmpty)}
          onActivate={press}
        />
      </box>
    </box>
  );
}
