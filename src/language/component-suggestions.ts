import type { GeneratedFile } from "./component-files";
import { importPlace } from "./import-place";
import type { Suggestion, TextEdit } from "./suggestion";

/** The server sorts names of the file before those that exist everywhere. */
const GLOBALS = "15";
const COMPONENT_NAME = /^(.+)(?:Vue|Svelte|Astro|Mdx)$/;

/** The server calls the component of `Box.vue` `BoxVue`, but everyone writes `Box`. */
function componentName({ label, importFrom }: Pick<Suggestion, "label" | "importFrom">): string | null {
  return /\.(?:vue|svelte|astro|mdx)$/.test(importFrom ?? "") ? (COMPONENT_NAME.exec(label)?.[1] ?? null) : null;
}

/** Shortens the names of components, and leaves out those that are imported already. */
export function withComponentNames(items: Suggestion[]): Suggestion[] {
  const known = new Set(items.filter(({ sortText }) => sortText < GLOBALS).map(({ label }) => label));
  return items.flatMap((item) => {
    const name = componentName(item);
    if (name === null) return [item];
    return known.has(name) ? [] : [{ ...item, label: name, insertText: name, filterText: name, kind: "component" }];
  });
}

/** Leaves out what exists only in the generated code, and adds the props in Vue's template, and Svelte's stores such as `$user`. */
export async function forComponent(
  items: Suggestion[],
  { code, origin }: GeneratedFile,
  content: string,
  from: number,
  ask: (offset: number) => Promise<Suggestion[]>,
): Promise<Suggestion[]> {
  const caretPlace = code.caretToGenerated(from);
  const isMember = content[from - 1] === ".";
  const isSvelte = origin.endsWith(".svelte");
  const isInTemplate = code.membersAt !== null && caretPlace !== null && (isSvelte || caretPlace > code.membersAt);
  const members = isInTemplate && !isMember && code.membersAt !== null ? await ask(code.membersAt) : [];
  const names = new Set(members.map(({ label }) => label));
  const guessed = new Set(code.guessedNames);
  const own = items.filter(({ label }) => {
    if (names.has(label) || (guessed.has(label) && isInTemplate && !isMember)) return false;
    return !label.startsWith("__") || content.includes(label);
  });
  const isTag = content[from - 1] === "<";
  // Members replace the word at the caret, not the place they were asked for.
  const all = [...members.map((each) => ({ ...each, from, insertText: each.filterText })), ...own];
  return isTag ? all.filter(({ label }) => /^\p{Lu}/u.test(label)) : all;
}

/** Moves a change from the generated code to the component. */
export function toComponentEdit(file: GeneratedFile, { start, end, text }: TextEdit): TextEdit | null {
  const { code } = file;
  const range = start === end ? null : code.toSource(start, end);
  if (range) return { ...range, text };
  const at = start === end ? code.caretToSource(start) : null;
  const place = importPlace(file);
  // Not right behind `<script>` or `---`, but in the line below.
  if (at !== null && (place === null || at >= place)) return { start: at, end: at, text };
  if (place === null) return null;
  // Scripts are often indented.
  const indent = /^[^\S\n]*/.exec(code.source.slice(place))?.[0] ?? "";
  return { start: place, end: place, text: `${indent}${text.trimEnd()}\n` };
}
