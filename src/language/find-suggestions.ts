import { pathToFileURL } from "node:url";
import { isComponentFile, type GeneratedFile } from "./component-files";
import type { TextPosition, TextRange } from "./find-definition";
import { forComponent, toComponentEdit, withComponentNames } from "./component-suggestions";
import { foreignModules } from "./frameworks";
import { importPlace } from "./import-place";
import type { OpenFile } from "./language-server";
import { serverFor } from "./shared-server";
import { kindName, wordStart, type Suggestion, type Suggestions, type TextEdit } from "./suggestion";
import { offsetOf, positionOf } from "./text-offsets";

interface CompletionItem {
  label: string;
  labelDetails?: { description?: string };
  kind?: number;
  sortText?: string;
  filterText?: string;
  insertText?: string;
  textEdit?: { newText: string; range?: TextRange; insert?: TextRange };
  additionalTextEdits?: Array<{ range: TextRange; newText: string }>;
  data?: { autoImport?: object; fileName?: string };
}

interface CompletionList {
  isIncomplete?: boolean;
  itemDefaults?: { editRange?: TextRange | { insert: TextRange } };
  items?: CompletionItem[];
}

const TEXT_KIND = 1;

/** The text that the server knows, and the caret in it. */
interface Place {
  path: string;
  text: string;
  caret: number;
  file?: GeneratedFile;
}

const startOf = (range: TextRange | { insert: TextRange } | undefined) =>
  range && ("insert" in range ? range.insert.start : range.start);

/** What can be written at the caret. Null without a server, or if the caret is not in code. */
export async function findSuggestions(
  root: string,
  files: OpenFile[],
  path: string,
  caret: number,
  trigger?: string,
): Promise<Suggestions | null> {
  const shared = serverFor(root);
  const content = files.find((file) => file.path === path)?.content;
  if (!shared || content === undefined) return null;
  const { server, components } = shared;
  const sent = await components.filesFor(files);

  let place: Place = { path, text: content, caret };
  if (isComponentFile(path)) {
    const found = components.caretToGenerated(path, caret);
    if (!found) return null;
    place = { path: found.file.path, text: found.file.code.text, caret: found.offset, file: found.file };
  }

  const ask = async (at: number, character?: string): Promise<CompletionList | null> => {
    const answer = await server.request(
      "textDocument/completion",
      {
        textDocument: { uri: pathToFileURL(place.path).href },
        position: positionOf(place.text, at),
        context: character === undefined ? { triggerKind: 1 } : { triggerKind: 2, triggerCharacter: character },
      },
      sent,
    );
    return Array.isArray(answer) ? { items: answer as CompletionItem[] } : (answer as CompletionList | null);
  };

  const list = await ask(place.caret, trigger);
  if (!list?.items) return null;
  /** The text before the caret is the same in both files. */
  const toSource = (position: TextPosition) => caret - (place.caret - offsetOf(place.text, position));
  const defaultStart = startOf(list.itemDefaults?.editRange);
  const from = defaultStart ? toSource(defaultStart) : wordStart(content, caret);
  const { file } = place;
  const canImport = !file || importPlace(file) !== null;

  const toSuggestion = (item: CompletionItem): Suggestion => {
    const own = startOf(item.textEdit?.range ?? (item.textEdit?.insert && { insert: item.textEdit.insert }));
    return {
      label: item.label,
      kind: kindName(item.kind),
      importFrom: item.data?.autoImport ? item.labelDetails?.description : undefined,
      insertText: item.textEdit?.newText ?? item.insertText ?? item.label,
      from: own ? toSource(own) : from,
      filterText: item.filterText ?? item.label,
      sortText: item.sortText ?? item.label,
      item,
    };
  };

  // In JavaScript, the server also lists all words of the file, with the unfinished one at the caret.
  const isOwnWord = ({ kind, label }: CompletionItem) => kind === TEXT_KIND && label === content.slice(from, caret);
  const isAdded = ({ label }: CompletionItem) => label === "__Svelte";
  const isForeign = await foreignModules({ path, content }, root);
  const isImportable = ({ data, labelDetails }: CompletionItem) =>
    !data?.autoImport || (canImport && !isForeign(labelDetails?.description ?? ""));
  let items = list.items.filter((item) => !isOwnWord(item) && !isAdded(item) && isImportable(item)).map(toSuggestion);
  if (file) items = await forComponent(items, file, content, from, async (at) => (await ask(at))?.items?.map(toSuggestion) ?? []);
  return {
    from,
    items: withComponentNames(items),
    isIncomplete: list.isIncomplete ?? false,
    findImports: (suggestion) => findImports(root, files, path, suggestion),
  };
}

/** `files` have to be those of the question, because the server answers for the same place again. */
async function findImports(
  root: string,
  files: OpenFile[],
  path: string,
  suggestion: Suggestion,
): Promise<TextEdit[]> {
  const shared = suggestion.importFrom === undefined ? null : serverFor(root);
  const content = files.find((file) => file.path === path)?.content;
  if (!shared || content === undefined) return [];
  const sent = await shared.components.filesFor(files);
  const item = suggestion.item as CompletionItem;
  const file = shared.components.generatedAt(item.data?.fileName ?? path);
  const resolved = (await shared.server.request("completionItem/resolve", item, sent)) as CompletionItem | null;
  return (resolved?.additionalTextEdits ?? []).flatMap(({ range, newText: original }) => {
    // The name of a component is another one for the server.
    const newText = item.label === suggestion.label ? original : original.replace(item.label, suggestion.label);
    const text = file?.code.text ?? content;
    const [start, end] = [offsetOf(text, range.start), offsetOf(text, range.end)];
    if (!file) return [{ start, end, text: newText }];
    return toComponentEdit(file, { start, end, text: newText }) ?? [];
  });
}
