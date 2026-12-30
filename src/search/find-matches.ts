export interface SearchMatch {
  /** The place in the file, both counted from 0. */
  line: number;
  character: number;
  length: number;
  /** The line around the match, shortened for display. */
  before: string;
  text: string;
  after: string;
}

const MAX_BEFORE = 20;
const MAX_LENGTH = 200;
const LINE_BREAK = /\r\n?|\n/;

const printable = (text: string) => text.replace(/\p{Cc}/gu, " ");

function textBefore(line: string, end: number): string {
  const before = line.slice(0, end).trimStart();
  return before.length > MAX_BEFORE ? `…${before.slice(1 - MAX_BEFORE)}` : before;
}

/** Finds up to `limit` matches. A match never spans several lines. */
export function findMatches(text: string, expression: RegExp, limit: number): SearchMatch[] {
  const matches: SearchMatch[] = [];
  for (const [line, content] of text.split(LINE_BREAK).entries()) {
    for (const { 0: found, index } of content.matchAll(expression)) {
      if (found === "") continue;
      if (matches.length >= limit) return matches;
      const end = index + found.length;
      matches.push({
        line,
        character: index,
        length: found.length,
        before: printable(textBefore(content, index)),
        text: printable(found.slice(0, MAX_LENGTH)),
        after: printable(content.slice(end, end + MAX_LENGTH)),
      });
    }
  }
  return matches;
}
