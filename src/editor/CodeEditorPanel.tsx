import { useRef } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { palette } from "../shared/theme";
import type { CaretPosition, ScrollOffset } from "./editor-store";
import type { EditorTab } from "./editor-tab";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import "./IndependentScrollEditor";
import { LineNumbers } from "./LineNumbers";
import { TabBar } from "./TabBar";
import { useBarOptions } from "./use-bar-options";
import { useHighlighting } from "./use-highlighting";
import { useLinks } from "./use-links";
import { useTabContent } from "./use-tab-content";
import { useViewportSync } from "./use-viewport-sync";

const BAR_MARGIN = 1;
const BORDER_WIDTH = 2;

export interface CodeEditorPanelProps {
  width: number;
  focused: boolean;
  tabs: EditorTab[];
  activePath: string | null;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
  onContent: (content: string) => void;
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  onCaret: (path: string, caret: CaretPosition) => void;
  onOpenLink: (url: string) => void;
  onSelect: () => void;
}

export function CodeEditorPanel(props: CodeEditorPanelProps) {
  const { width, focused, tabs, activePath, scrollOffsets, carets, onScrollOffset, onCaret, onContent, onSelect } = props;
  const activeTab = tabs.find((tab) => tab.path === activePath);
  const content = activeTab?.content ?? "";
  const filetype = activeTab?.filetype ?? "text";
  const isEmpty = activePath === null;
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const textColor = focused ? palette.text : palette.textDim;

  const textareaRef = useRef<IndependentScrollEditor | null>(null);
  const loadedPathRef = useRef<string | null>(null);
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);

  const { visibleLines, scrollVertical, scrollHorizontal } = useViewportSync(
    textareaRef,
    verticalBarRef,
    horizontalBarRef,
  );
  const { syntaxStyle, paintFromCache } = useHighlighting({
    textareaRef,
    loadedPathRef,
    filetype,
    isEmpty,
    onContent,
  });
  useTabContent({
    textareaRef,
    loadedPathRef,
    activePath,
    content,
    scrollOffsets,
    carets,
    onScrollOffset,
    onCaret,
    paintFromCache,
  });
  const onLinkMouse = useLinks({ textareaRef, syntaxStyle, filetype, onOpenLink: props.onOpenLink });
  const barOptions = useBarOptions({ verticalBarRef, horizontalBarRef, focused, surface, onSelect });

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title=" code editor "
      titleColor={textColor}
      titleAlignment="center"
      backgroundColor={surface}
      flexDirection="column"
      width={width}
      flexGrow={1}
      flexShrink={1}
      onMouseDown={onSelect}
      onMouseUp={onSelect}
      onMouseScroll={onSelect}
    >
      <TabBar
        width={width - BORDER_WIDTH}
        focused={focused}
        tabs={tabs}
        activePath={activePath}
        onActivate={props.onActivate}
        onClose={props.onClose}
      />
      {isEmpty ? (
        <box flexDirection="column" alignItems="center" justifyContent="center" flexGrow={1} minHeight={0}>
          <text fg={palette.muted}>no file open</text>
        </box>
      ) : (
        <box flexDirection="row" flexGrow={1} minHeight={0}>
          <box flexDirection="column" flexGrow={1} minHeight={0}>
            <box flexDirection="row" flexGrow={1} minHeight={0}>
              <LineNumbers lines={visibleLines} focused={focused} surface={surface} />
              <box flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
                <independent-scroll-editor
                  ref={textareaRef}
                  onMouse={onLinkMouse}
                  focused={focused}
                  initialValue={content}
                  syntaxStyle={syntaxStyle}
                  textColor={textColor}
                  focusedTextColor={textColor}
                  backgroundColor={surface}
                  focusedBackgroundColor={surface}
                  wrapMode="none"
                  flexGrow={1}
                  flexShrink={1}
                  flexBasis={0}
                  minHeight={0}
                />
              </box>
            </box>
            <scroll-bar
              ref={horizontalBarRef}
              orientation="horizontal"
              showArrows
              height={1}
              marginX={BAR_MARGIN}
              flexShrink={0}
              onChange={scrollHorizontal}
              {...barOptions.horizontal}
            />
          </box>
          <scroll-bar
            ref={verticalBarRef}
            orientation="vertical"
            showArrows
            width={1}
            marginY={BAR_MARGIN}
            flexShrink={0}
            onChange={scrollVertical}
            {...barOptions.vertical}
          />
        </box>
      )}
    </box>
  );
}
