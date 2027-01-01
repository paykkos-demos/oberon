const REGEXP = /\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//y;
const QUOTED = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/y;
const COMMENT = /\/\/.*|\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))/y;
/** The code before an expression. A `/` or `<` after anything else is an operator. */
const BEFORE_EXPRESSION =
  /(?:^|[(,=:[!&|?{;+\-*%~^]|=>|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|await|yield|default))\s*$/;
const TAG_START = /<(?:>|([A-Za-z_$][\w$.:-]*)(\s*)(extends\b|[\s\S]?))/y;

const BACKTICK = /`/g;
/** What would start a string or comment outside of a regular expression. */
const STRAY_IN_REGEXP = /["'`]|(?<=\/)[/*]/g;

function matchEnd(pattern: RegExp, source: string, index: number): number {
  pattern.lastIndex = index;
  return pattern.test(source) ? pattern.lastIndex : -1;
}

/** The end of a comment at `index`, or -1. */
export function endOfComment(source: string, index: number): number {
  // Text in JSX can hold a web address, which is no comment.
  return source[index] !== "/" || source[index - 1] === ":" ? -1 : matchEnd(COMMENT, source, index);
}

/** The end of a string or regular expression at `index`, or -1. `before` is the code before it. */
export function endOfLiteral(source: string, index: number, before: () => string): number {
  const char = source[index];
  if (char === '"' || char === "'") return matchEnd(QUOTED, source, index);
  return char === "/" && BEFORE_EXPRESSION.test(before()) ? matchEnd(REGEXP, source, index) : -1;
}

/** Where the library would wrongly see a string or comment start in this string, comment or regular expression. */
export function strayIn(literal: string, isRegexp: boolean): number[] {
  return [...literal.matchAll(isRegexp ? STRAY_IN_REGEXP : BACKTICK)].map(({ index }) => index);
}

/** Whether the `<` at `index` starts a JSX tag, and not a comparison or type parameters. */
export function startsTag(source: string, index: number, before: () => string): boolean {
  if (!BEFORE_EXPRESSION.test(before())) return false;
  TAG_START.lastIndex = index;
  const match = TAG_START.exec(source);
  if (!match) return false;
  const [, name, space, next] = match;
  if (name === undefined) return true;
  if (name === "const" || next === "extends") return false;
  // `<T>(x: T) => x` looks like a tag with text, but nothing closes it.
  if (next === ">" && source[TAG_START.lastIndex] === "(") return source.includes(`</${name}`, index);
  return space === "" ? /^[>/<{]?$/.test(next) : !/[,=]/.test(next);
}
