import type { CliRenderer, Renderable } from "@opentui/core";
import { AGENT_INPUT_ID, AGENT_OUTPUT_ID } from "../agent/element-ids";
import { CHANGED_TEXT_ID } from "../changes/change-tab";
import { EDITOR_TEXT_ID } from "../editor/editor-panel-props";
import { useEditorStore } from "../editor/editor-store";
import { useNavigationStore } from "../navigation/navigation-store";
import { showsPicture } from "../pictures/picture-files";
import { searchFieldId, useSearchStore } from "../search/search-store";
import type { TextCommand } from "../shared/clipboard-keys";
import { isModalOpen, modalFieldId } from "../shared/modal-store";
import { writeClipboard } from "../shared/clipboard";
import { isHistoryElement, type HistoryElement } from "../shared/report-edit";
import { copyFrom, cutFrom, pasteInto, selectAllOf } from "../shared/text-clipboard";
import { useFocusStore } from "./focus-store";

/** The text element of the active tab. A picture or changes hide the one for editing, which must not change then. */
function editorTextId(): string | null {
  const { tabs, activePath } = useEditorStore.getState();
  const tab = tabs.find(({ path }) => path === activePath);
  if (tab?.changes) return CHANGED_TEXT_ID;
  return tab && showsPicture(tab) ? null : EDITOR_TEXT_ID;
}

/** The text that gets the keys, or null while a list has the focus, such as the file tree. */
function focusedText(renderer: CliRenderer): HistoryElement | null {
  const { focused } = useFocusStore.getState();
  let id: string | null = null;
  if (isModalOpen()) id = modalFieldId();
  else if (focused === "editor") id = editorTextId();
  else if (focused === "agent-input") id = AGENT_INPUT_ID;
  else if (focused === "navigation" && useNavigationStore.getState().activeTab === "search") {
    id = searchFieldId(useSearchStore.getState().activeField);
  }
  const element = id === null ? undefined : renderer.root.findDescendantById(id);
  return isHistoryElement(element) ? element : null;
}

export function isInOutput(element: Renderable | null): boolean {
  for (let each = element; each; each = each.parent) if (each.id === AGENT_OUTPUT_ID) return true;
  return false;
}

/** The selected text of the agent's output. A selection can reach into other panels, which do not count. */
export function selectedOutput(renderer: CliRenderer): string {
  const texts = (renderer.getSelection()?.selectedRenderables ?? [])
    .filter((text) => !text.isDestroyed && isInOutput(text))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return texts.reduce((result, text, index) => {
    if (index === 0) return text.getSelectedText();
    return `${result}${text.y === texts[index - 1].y ? " " : "\n"}${text.getSelectedText()}`;
  }, "");
}

export function runOn(element: HistoryElement, command: TextCommand): void {
  if (element.isDestroyed) return;
  if (element.isReadOnly && (command === "cut" || command === "paste")) return;
  if (command === "cut") cutFrom(element);
  else if (command === "copy") copyFrom(element);
  else if (command === "paste") void pasteInto(element);
  else selectAllOf(element);
}

/** Runs a command on the text that has the focus. Returns false if there is none that it applies to. */
export function runTextCommand(renderer: CliRenderer, command: TextCommand): boolean {
  if (command === "copy" && useFocusStore.getState().focused === "agent-output") {
    const text = selectedOutput(renderer);
    if (text !== "") void writeClipboard(text);
    return text !== "";
  }
  const element = focusedText(renderer);
  if (element) runOn(element, command);
  return element !== null;
}
