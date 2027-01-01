import { useRef } from "react";
import type { BoxRenderable, MouseEvent, ScrollBarRenderable } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";
import { CHANGE_TAB_LABELS } from "../changes/change-tab";
import { ScrollArea } from "../shared/ScrollArea";
import { CONTENT_MARGIN } from "../shared/layout";
import { palette } from "../shared/theme";
import { EDITOR_TEXT_ID, type CodeEditorPanelProps } from "./editor-panel-props";
import { isUnsaved } from "./editor-tab";
import { InfoBox } from "./InfoBox";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import "./IndependentScrollEditor";
import { LineNumbers } from "./LineNumbers";
import { showsPicture } from "../pictures/picture-files";
import { SuggestionList } from "./SuggestionList";
import { TabChanges } from "./TabChanges";
import { TabBar } from "./TabBar";
import { TabPicture } from "./TabPicture";
import { useDefinitionLinks } from "./use-definition-links";
import { useEditHistory } from "../shared/use-edit-history";
import { useFolding } from "./use-folding";
import { useHighlighting } from "./use-highlighting";
import { useIndentation } from "./use-indentation";
import { useLinks } from "./use-links";
import { useMatchingPairs } from "./use-matching-pairs";
import { useNameInfo } from "./use-name-info";
import { useReveal } from "./use-reveal";
import { useSuggestions } from "./use-suggestions";
import { useTabContent } from "./use-tab-content";
import { useViewportSync } from "./use-viewport-sync";

const BORDER_WIDTH = 2;

export function CodeEditorPanel(props: CodeEditorPanelProps) {
  const { width, focused, tabs, activePath, scrollOffsets, carets, onScrollOffset, onCaret, onSelect } = props;
  const activeTab = tabs.find((tab) => tab.path === activePath);
  const content = activeTab?.content ?? "";
  const filetype = activeTab?.filetype ?? "text";
  const isEmpty = activePath === null;
  const isPicture = activeTab !== undefined && showsPicture(activeTab);
  const hasChanges = activeTab?.changes !== undefined;
  const isTextHidden = isPicture || hasChanges;
  // Changes have a text element of their own, so the one for editing has no file then.
  const textPath = hasChanges ? null : activePath;
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const textColor = focused ? palette.text : palette.textDim;

  const panelRef = useRef<BoxRenderable | null>(null);
  const textareaRef = useRef<IndependentScrollEditor | null>(null);
  const loadedPathRef = useRef<string | null>(null);
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);

  const { visibleLines, scrollVertical, scrollHorizontal } = useViewportSync(
    textareaRef,
    verticalBarRef,
    horizontalBarRef,
  );
  const { syntaxStyle, painted, paintLoaded } = useHighlighting({
    textareaRef,
    loadedPathRef,
    filetype,
    isEmpty,
  });
  useTabContent({
    textareaRef,
    loadedPathRef,
    activePath: textPath,
    activeId: hasChanges ? undefined : activeTab?.id,
    content,
    scrollOffsets,
    carets,
    folds: props.folds,
    onScrollOffset,
    onCaret,
    paintLoaded,
  });
  const suggestions = useSuggestions({
    textareaRef,
    path: textPath,
    isActive: focused && !isTextHidden && !props.isCovered,
    findSuggestions: props.findSuggestions,
  });
  // A space from Tab must not open the list, or else the next Tab would accept an entry.
  useIndentation({ textareaRef, tab: activeTab, onIndented: suggestions.close });
  useEditHistory({
    textareaRef,
    loadedPathRef,
    isEmpty,
    content,
    restored: props.restored,
    onContent: (text, edited) => {
      props.onContent(text, edited);
      suggestions.onEdit(text, edited);
    },
    onHistoryStep: props.onHistoryStep,
    onRestored: () => {
      textareaRef.current?.releaseViewport();
      suggestions.close();
      props.onRestored();
    },
  });
  useReveal({ textareaRef, loadedPathRef, reveal: props.reveal, onRevealed: props.onRevealed });
  const onLinkMouse = useLinks({ textareaRef, syntaxStyle, filetype, onOpenLink: props.onOpenLink });
  const onDefinitionMouse = useDefinitionLinks({
    textareaRef,
    syntaxStyle,
    path: textPath,
    filetype,
    findDefinition: props.findDefinition,
    onOpenDefinition: props.onOpenDefinition,
  });
  const onPairMouse = useMatchingPairs({ textareaRef, syntaxStyle, path: textPath, filetype, focused: focused && !isTextHidden, painted });
  const nameInfo = useNameInfo({
    textareaRef,
    path: textPath,
    isActive: !isTextHidden && !props.isCovered && !suggestions.shown,
    size: `${width}x${useTerminalDimensions().height}`,
    findInfo: props.findInfo,
  });
  const folding = useFolding({
    textareaRef,
    loadedPathRef,
    path: textPath,
    content,
    painted,
    folded: props.folds,
    onFolds: props.onFolds,
  });
  const selectPanel = () => {
    suggestions.close();
    onSelect();
  };
  const onTextMouse = (event: MouseEvent) => {
    folding.onMouse(event);
    onLinkMouse(event);
    onDefinitionMouse(event);
    onPairMouse(event);
    nameInfo.onMouse(event);
  };

  return (
    <box
      ref={panelRef}
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title=" code editor "
      titleColor={textColor}
      titleAlignment="center"
      backgroundColor={surface}
      flexDirection="column"
      paddingX={CONTENT_MARGIN}
      width={width}
      flexGrow={1}
      flexShrink={1}
      // OpenTUI stops a box from shrinking when its width changes. Without these two, it would then be as tall as its text.
      flexBasis={0}
      minHeight={0}
      // Many rows of tabs can be taller than a low window.
      overflow="hidden"
      onMouseDown={selectPanel}
      onMouseUp={onSelect}
      onMouseScroll={selectPanel}
    >
      <TabBar
        width={width - BORDER_WIDTH - 2 * CONTENT_MARGIN}
        focused={focused}
        tabs={tabs.map((tab) => ({
          path: tab.path,
          name: tab.name,
          label: tab.changes && CHANGE_TAB_LABELS[tab.changes.group],
          isUnsaved: isUnsaved(tab),
          change: props.changeOf(tab),
        }))}
        activePath={activePath}
        peekPath={props.peekPath}
        onActivate={props.onActivate}
        onKeep={props.onKeep}
        onClose={props.onClose}
      />
      {activeTab && <TabPicture tab={activeTab} focused={focused} onPicture={props.onPicture} onSelect={onSelect} />}
      {activeTab?.changes && (
        <TabChanges
          tab={activeTab}
          focused={focused}
          scrollOffsets={scrollOffsets}
          carets={carets}
          onScrollOffset={onScrollOffset}
          onCaret={onCaret}
          onSelect={onSelect}
        />
      )}
      {isEmpty ? (
        <box flexDirection="column" alignItems="center" justifyContent="center" flexGrow={1} minHeight={0}>
          <text fg={palette.muted}>no file open</text>
        </box>
      ) : (
        // Behind a picture or changes, the text stays mounted, so the other tabs keep their carets and scroll positions.
        <box visible={!isTextHidden} flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
          <ScrollArea
            verticalBarRef={verticalBarRef}
            horizontalBarRef={horizontalBarRef}
            focused={focused}
            surface={surface}
            onSelect={selectPanel}
            onScrollVertical={scrollVertical}
            onScrollHorizontal={scrollHorizontal}
          >
            <LineNumbers
              lines={visibleLines}
              marks={folding.marks}
              focused={focused}
              surface={surface}
              onToggleFold={folding.toggle}
            />
            <box ref={folding.pointer} flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
              <independent-scroll-editor
                id={EDITOR_TEXT_ID}
                ref={textareaRef}
                onMouse={onTextMouse}
                focused={focused && !isTextHidden}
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
          </ScrollArea>
        </box>
      )}
      {nameInfo.info && (
        <InfoBox
          info={nameInfo.info}
          boxRef={nameInfo.boxRef}
          textareaRef={textareaRef}
          panelRef={panelRef}
          onMouseOut={nameInfo.onBoxOut}
        />
      )}
      {suggestions.shown && (
        <SuggestionList
          shown={suggestions.shown}
          textareaRef={textareaRef}
          panelRef={panelRef}
          onHighlight={suggestions.highlight}
          onAccept={suggestions.accept}
          onClose={suggestions.close}
        />
      )}
    </box>
  );
}
