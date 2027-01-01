import { useEffect, useRef } from "react";
import type { KeyEvent, ScrollBarRenderable } from "@opentui/core";
import type { ScrollOffset } from "../editor/editor-store";
import { useViewportSync } from "../editor/use-viewport-sync";
import { textPointer } from "../shared/mouse-pointer";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import type { CaretPosition } from "../shared/undo-history";
import { changeDirectionForKey } from "./change-keys";
import { CHANGED_TEXT_ID } from "./change-tab";
import { ChangeBar } from "./ChangeBar";
import "./ChangedText";
import { ChangeNumbers } from "./ChangeNumbers";
import type { FileDiff } from "./file-diff";
import { useChangedText } from "./use-changed-text";

export interface ChangeViewProps {
  diff: FileDiff;
  filetype: string;
  focused: boolean;
  /** Where the tab was when it was last shown. */
  scroll: ScrollOffset | undefined;
  caret: CaretPosition | undefined;
  onScrollOffset: (offset: ScrollOffset) => void;
  onCaret: (caret: CaretPosition) => void;
  onSelect: () => void;
}

/** The text of a file with its changes. It can be read and copied, but not edited. */
export function ChangeView(props: ChangeViewProps) {
  const { diff, focused, onSelect } = props;
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  const { textRef, syntaxStyle, goToChange } = useChangedText(props);
  const { scrollVertical, scrollHorizontal } = useViewportSync(textRef, verticalBarRef, horizontalBarRef);
  const textColor = focused ? palette.text : palette.textDim;
  const hasLines = diff.lines.length > 0;

  useEffect(() => {
    if (!textRef.current) return;
    textRef.current.onKeyBefore = (key: KeyEvent) => {
      const direction = changeDirectionForKey(key);
      if (direction !== null) goToChange(direction);
      return direction !== null;
    };
  }, [hasLines, goToChange, textRef]);

  return (
    <box flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
      <ChangeBar diff={diff} onGo={goToChange} />
      {hasLines ? (
        <ScrollArea
          verticalBarRef={verticalBarRef}
          horizontalBarRef={horizontalBarRef}
          focused={focused}
          surface={focused ? palette.surfaceFocus : palette.panel}
          onSelect={onSelect}
          onScrollVertical={scrollVertical}
          onScrollHorizontal={scrollHorizontal}
        >
          <ChangeNumbers lines={diff.lines} textRef={textRef} focused={focused} />
          <box ref={textPointer} flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
            <changed-text
              id={CHANGED_TEXT_ID}
              ref={textRef}
              focused={focused}
              syntaxStyle={syntaxStyle}
              textColor={textColor}
              focusedTextColor={textColor}
              backgroundColor="transparent"
              focusedBackgroundColor="transparent"
              wrapMode="none"
              flexGrow={1}
              flexShrink={1}
              flexBasis={0}
              minHeight={0}
            />
          </box>
        </ScrollArea>
      ) : (
        <box alignItems="center" justifyContent="center" flexGrow={1} minHeight={0} paddingX={1}>
          <text fg={palette.muted}>{diff.note}</text>
        </box>
      )}
    </box>
  );
}
