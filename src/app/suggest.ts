import { useEditorStore } from "../editor/editor-store";
import { fileTabs } from "../editor/editor-tab";
import { useTreeStore } from "../file-tree/tree-store";
import { isMarkdown } from "../highlighting/languages";
import { hasDefinitions } from "../language/component-files";
import { findSuggestions } from "../language/find-suggestions";
import type { FindSuggestions } from "../language/suggestion";
import { suggestWords } from "../language/word-suggestions";

const isProse = (filetype: string) => filetype === "text" || isMarkdown(filetype);

/** Suggestions from the language server, or else the words of the open tabs in the same language, as in VS Code. */
export const suggest: FindSuggestions = async (path, caret, { trigger, isManual }) => {
  const tabs = fileTabs(useEditorStore.getState().tabs);
  const tab = tabs.find((each) => each.path === path);
  if (!tab) return null;
  const hasServer = hasDefinitions(path);
  if (hasServer) {
    const found = await findSuggestions(useTreeStore.getState().root, tabs, path, caret, trigger);
    if (found && found.items.length > 0) return found;
  }
  // Nobody wants words to come up by themselves in a text or a comment.
  if (!isManual && (hasServer || trigger !== undefined || isProse(tab.filetype))) return null;
  const others = tabs.filter((each) => each !== tab && each.filetype === tab.filetype).map(({ content }) => content);
  return suggestWords(tab.content, caret, others, tab.filetype);
};
