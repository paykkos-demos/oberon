export interface TemplateRange {
  start: number;
  end: number;
  /** `text` is a template's own text, `delimiter` is `${` or `}`, `stray` is a quote that opens nothing. */
  kind: "text" | "delimiter" | "stray";
}

const REGEXP = /\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//y;
const QUOTED = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/y;
const COMMENT = /\/\/.*|\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))/y;
const BEFORE_REGEXP = /(?:^|[(,=:[!&|?{;+\-*%~^]|=>|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|await|yield))\s*$/;
const LOOK_BACK = 40;

function matchEnd(pattern: RegExp, source: string, index: number): number {
  pattern.lastIndex = index;
  return pattern.test(source) ? pattern.lastIndex : -1;
}

/** The end of a comment, string or regular expression that starts at `index`, or -1. */
function endOfLiteral(source: string, index: number): number {
  const char = source[index];
  if (char === '"' || char === "'") return matchEnd(QUOTED, source, index);
  if (char !== "/") return -1;
  // Text in JSX can hold a web address, which is no comment.
  const comment = source[index - 1] === ":" ? -1 : matchEnd(COMMENT, source, index);
  if (comment !== -1) return comment;
  const before = source.slice(Math.max(0, index - LOOK_BACK), index);
  return BEFORE_REGEXP.test(before) ? matchEnd(REGEXP, source, index) : -1;
}

/** Finds the parts of JavaScript or TypeScript template literals that are not code, and stray quotes, in order. */
export function findTemplates(source: string): TemplateRange[] {
  const ranges: TemplateRange[] = [];
  /** For each `${` still open, how many `{` inside it are open. */
  const openBraces: number[] = [];
  let index = 0;

  /** Reads a template's text up to its next `${` or its end. `start` may be the opening backtick. */
  const readText = (start: number, from: number) => {
    index = from;
    while (index < source.length) {
      if (source[index] === "\\") index += 2;
      else if (source[index] === "`") {
        ranges.push({ start, end: ++index, kind: "text" });
        return;
      } else if (source.startsWith("${", index)) {
        if (index > start) ranges.push({ start, end: index, kind: "text" });
        ranges.push({ start: index, end: index + 2, kind: "delimiter" });
        openBraces.push(0);
        index += 2;
        return;
      } else index++;
    }
    index = source.length;
    if (index > start) ranges.push({ start, end: index, kind: "text" });
  };

  while (index < source.length) {
    const char = source[index];
    const last = openBraces.length - 1;
    const literalEnd = endOfLiteral(source, index);
    if (literalEnd !== -1) {
      for (let at = source.indexOf("`", index); at !== -1 && at < literalEnd; at = source.indexOf("`", at + 1)) {
        ranges.push({ start: at, end: at + 1, kind: "stray" });
      }
      index = literalEnd;
    } else if (char === "`") {
      readText(index, index + 1);
    } else if (char === "}" && openBraces[last] === 0) {
      openBraces.pop();
      ranges.push({ start: index, end: index + 1, kind: "delimiter" });
      readText(index + 1, index + 1);
    } else {
      if (char === '"' || char === "'") ranges.push({ start: index, end: index + 1, kind: "stray" });
      if (last >= 0 && char === "{") openBraces[last]++;
      if (last >= 0 && char === "}") openBraces[last]--;
      index++;
    }
  }
  return ranges;
}
