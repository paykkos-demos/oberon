import type { Markup } from "../highlighting/markup";
import type { GeneratedCode } from "./generated-code";

const QUOTES = /["'`]/;

/** Where the pattern matches outside of all brackets and strings. The pattern must be sticky. */
export function topLevelMatches(text: string, pattern: RegExp, opening = "([{", closing = ")]}"): number[] {
  const found: number[] = [];
  let depth = 0;
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote !== "") {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
      continue;
    }
    pattern.lastIndex = i;
    if (depth === 0 && pattern.test(text)) found.push(i);
    if (QUOTES.test(char)) quote = char;
    else if (opening.includes(char)) depth++;
    else if (closing.includes(char) && text[i - 1] !== "=") depth--;
  }
  return found;
}

/** Adds a type for each parameter in the `generic` attribute of Vue, or the `generics` of Svelte. */
function addGenerics(code: GeneratedCode, scriptStart: number): void {
  const tagStart = code.source.lastIndexOf("<script", scriptStart);
  const match = /\sgenerics?\s*=\s*(["'])([\s\S]*?)\1/.exec(code.source.slice(tagStart, scriptStart));
  if (!match) return;
  const text = match[2];
  const start = tagStart + match.index + match[0].length - 1 - text.length;
  let from = 0;
  for (const to of [...topLevelMatches(text, /,/y, "([{<", ")]}>"), text.length]) {
    const parameter = /^(\s*(?:const\s+)?)([\w$]+)(\s+extends\s+)?/.exec(text.slice(from, to));
    if (parameter) {
      const name = start + from + parameter[1].length;
      code.add("\ntype ").copy(name, name + parameter[2].length).add(" = ");
      if (parameter[3]) code.copy(start + from + parameter[0].length, start + to).add(";");
      else code.add("any;");
    }
    from = to + 1;
  }
}

/** Adds the scripts of a component, which all share their names. `copy` adds the code of one. */
export function addScripts(code: GeneratedCode, { embedded }: Markup, copy: (start: number, end: number) => void): void {
  for (const { start, end, element } of embedded) {
    if (element !== "script") continue;
    addGenerics(code, start);
    code.add("\n");
    copy(start, end);
    code.add("\n;");
  }
}
