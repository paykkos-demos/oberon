import { useRef, useState } from "react";
import type { KeyBinding, ScrollBarRenderable } from "@opentui/core";
import type { IndependentScrollEditor } from "../editor/IndependentScrollEditor";
import "../editor/IndependentScrollEditor";
import { useViewportSync } from "../editor/use-viewport-sync";
import { Button } from "../shared/Button";
import { textPointer } from "../shared/mouse-pointer";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";

const PLACEHOLDER = 'Ask anything… "What is the tech stack of this project?"';

const QUESTION_PLACEHOLDER = "Type your answer…";

const KEYS: KeyBinding[] = [
  { name: "return", action: "submit" },
  { name: "return", shift: true, action: "newline" },
  { name: "return", meta: true, action: "newline" },
  { name: "linefeed", action: "newline" },
];

interface PromptInputProps {
  focused: boolean;
  isConnected: boolean;
  isRunning: boolean;
  /** Whether the text answers a question of the agent. */
  isAsked: boolean;
  /** Returns whether the text was used. If not, it stays. */
  onSubmit: (text: string) => boolean;
  onStop: () => void;
  onSelect: () => void;
}

/** Plain text of any length and the button that sends it. Long lines wrap, so it only scrolls up and down. */
export function PromptInput(props: PromptInputProps) {
  const { focused, isConnected, isRunning, isAsked, onSubmit, onStop, onSelect } = props;
  const [isEmpty, setEmpty] = useState(true);
  const textareaRef = useRef<IndependentScrollEditor | null>(null);
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  const { scrollVertical, scrollHorizontal } = useViewportSync(textareaRef, verticalBarRef, horizontalBarRef);
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const color = focused ? palette.text : palette.textDim;

  const submit = () => {
    const textarea = textareaRef.current;
    if (textarea && onSubmit(textarea.plainText)) textarea.clear();
  };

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
            ref={textareaRef}
            focused={focused}
            textColor={color}
            focusedTextColor={color}
            backgroundColor={surface}
            focusedBackgroundColor={surface}
            keyBindings={KEYS}
            onSubmit={submit}
            onContentChange={() => setEmpty(textareaRef.current?.plainText.trim() === "")}
            placeholder={isAsked ? QUESTION_PLACEHOLDER : PLACEHOLDER}
            placeholderColor={palette.muted}
            wrapMode="word"
            flexGrow={1}
            minHeight={0}
          />
        </box>
      </ScrollArea>
      <box flexShrink={0} justifyContent="flex-end" paddingX={1}>
        {isRunning && !isAsked ? (
          <Button label="Stop" onActivate={onStop} />
        ) : (
          <Button label="Send" disabled={!isConnected || isEmpty} onActivate={submit} />
        )}
      </box>
    </box>
  );
}
