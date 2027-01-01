import type { TokenLine } from "ts-syntax-highlighter";
import { REGEXP_SCOPE, tokenStyleName, type TokenStyleName } from "./token-style";

/** Where each bracket with a partner is, and where that partner is. Both directions are in it. */
export type BracketPairs = ReadonlyMap<number, number>;

const BRACKETS = /[()[\]{}]/g;
const OPENING: Partial<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };
/** Brackets in these only pair with each other, and not with those of the code around them. */
const LITERALS: ReadonlySet<string> = new Set<TokenStyleName>(["string", "comment", "markup.raw"]);

interface Context {
  /** What kind of literal this is, or null for code. */
  literal: string | null;
  open: Array<{ char: string; at: number }>;
}

/** Finds the pairs of (), [] and {}. `lines` are the tokens of the source. */
export function findBrackets(source: string, lines: TokenLine[]): BracketPairs {
  const pairs = new Map<number, number>();
  // A template literal can hold code, which can hold another literal.
  const contexts: Context[] = [{ literal: null, open: [] }];
  const top = () => contexts[contexts.length - 1];

  const close = (char: string, at: number) => {
    const opening = OPENING[char];
    // The `}` of a `${` leads back to the template.
    const endsCode = char === "}" && top().literal === null && contexts.length > 1;
    if (endsCode && !top().open.some((bracket) => bracket.char === "{")) contexts.pop();
    const { open } = top();
    for (let i = open.length - 1; i >= 0; i--) {
      if (open[i].char === opening) {
        pairs.set(open[i].at, at);
        pairs.set(at, open[i].at);
        open.length = i;
        return;
      }
      // A stray bracket, such as the one in `a) ;;`, does not reach out of its block.
      if (open[i].char === "{") return;
    }
  };

  const readToken = (content: string, type: string, literal: string | null, start: number) => {
    const isBlank = content.trim() === "";
    const startsCode = top().literal !== null && type === "operator" && content === "${";
    // Comments in a row are one text.
    const goesOn = literal === top().literal || startsCode || (isBlank && top().literal === "comment");
    if (!goesOn && top().literal !== null) contexts.pop();
    if (literal !== null && top().literal !== literal) contexts.push({ literal, open: [] });
    for (const { 0: char, index } of content.matchAll(BRACKETS)) {
      if (char in OPENING) close(char, start + index);
      else top().open.push({ char, at: start + index });
    }
    if (startsCode) contexts.push({ literal: null, open: [] });
  };

  let lineStart = 0;
  source.split("\n").forEach((text, index) => {
    for (const token of lines[index]?.tokens ?? []) {
      const style = token.scopes.includes(REGEXP_SCOPE) ? "regexp" : tokenStyleName(token);
      const literal = style === "regexp" || LITERALS.has(style) ? style : null;
      readToken(token.content, token.type, literal, lineStart + token.offset);
    }
    lineStart += text.length + 1;
  });
  return pairs;
}
