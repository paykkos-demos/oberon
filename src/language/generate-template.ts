import { TemplateScanner } from "../highlighting/scan-template";
import type { TagName } from "../highlighting/tags";
import { GeneratedCode } from "./generated-code";

/** What is open around the current place: an element, or the code in `{ }`. */
type Open = { tag: TagName | null };

const ASTRO = `
declare const Astro: import("astro").AstroGlobal<Props>;
`;

/**
 * Turns the template of Astro or MDX into expressions, next to its imports and other code. An element becomes an array
 * of its component and of everything inside. This works wherever JSX can be, and needs no valid JSX.
 */
function generateModule(source: string, scanner: TemplateScanner): GeneratedCode {
  const code = new GeneratedCode(source);
  const open: Open[] = [];
  const tagAt = new Map(scanner.tags.map((tag) => [tag.start, tag]));
  const isModuleCode = (offset: number) => scanner.moduleCode.some(({ start, end }) => offset >= start && offset < end);
  const embeddedStarts = new Set(scanner.embedded.map(({ start }) => start));
  let index = 0;
  let tag: TagName | null = null;
  let isClosing = false;

  /** Ends what is open, down to the first `length` ones. */
  const closeDownTo = (length: number) => {
    while (open.length > length) {
      open.pop();
      code.add("\n]");
      const outer = open.at(-1);
      if (outer?.tag) code.add(",");
      else if (!outer && !isModuleCode(index)) code.add(";\n");
    }
  };
  /** Copies what is between the parts, except for text outside of all code, styles and scripts. */
  const copyCode = (end: number) => {
    const isCode = (open.length > 0 || isModuleCode(index)) && !embeddedStarts.has(index);
    if (isCode) code.copy(index, end);
  };

  for (const [number, { start, end, type }] of scanner.parts.entries()) {
    if (start > index) copyCode(start);
    index = start;
    const text = source.slice(start, end);
    if (type === "template" || type === "stray") code.copy(start, end);
    else if (text === "${") {
      open.push({ tag: null });
      code.copy(start, end);
    } else if (type === "operator" && text === "{") {
      open.push({ tag: null });
      code.add("[");
    } else if (type === "operator" && text === "}") {
      const at = open.findLastIndex((each) => each.tag === null);
      const next = scanner.parts[number + 1];
      const isInTemplate = next?.start === end && next.type === "template";
      closeDownTo(at + 1);
      if (isInTemplate) {
        open.pop();
        code.copy(start, end);
      } else closeDownTo(at);
    } else if (type === "punctuation" && (text === "<" || text === "</")) {
      tag = tagAt.get(end) ?? null;
      isClosing = text === "</";
      if (!isClosing) {
        code.add("[");
        open.push({ tag: tag ?? { name: "", start: end, end, partner: null } });
      }
    } else if (type === "component" && open.at(-1)?.tag) code.copy(start, end).add(",");
    else if (type === "punctuation" && (text === ">" || text === "/>")) {
      const opening = isClosing ? tag?.partner : null;
      const at = opening ? open.findIndex((each) => each.tag === opening) : -1;
      if (at !== -1) closeDownTo(at);
      else if (!isClosing && (text === "/>" || (tag && !tag.partner))) closeDownTo(open.length - 1);
    }
    index = end;
  }
  if (index < source.length) copyCode(source.length);
  closeDownTo(0);
  return code;
}

/** The code of an Astro or MDX file, and that of each `<script>`, which has names of its own. */
export function generateTemplate(source: string, isMdx: boolean): GeneratedCode[] {
  const scanner = new TemplateScanner(source, isMdx).scan();
  const main = generateModule(source, scanner);
  if (!isMdx) {
    const hasProps = /\b(?:interface|type)\s+Props\b/.test(main.text);
    main.add(hasProps ? ASTRO : ASTRO.replace("<Props>", ""));
  }
  if (!/\bexport\s+default\b/.test(main.text)) main.add("\nexport default {} as any;\n");
  const scripts = scanner.embedded.filter(({ element }) => element === "script");
  return [main, ...scripts.map(({ start, end }) => new GeneratedCode(source).copy(start, end).add("\nexport {};\n"))];
}
