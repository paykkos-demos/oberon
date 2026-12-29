export interface TextLink {
  url: string;
  start: number;
}

const URL_START = /\b(?:https?:\/\/|mailto:)[^\s<>"`|]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?'*_~]+$/;
const CLOSING: Record<string, string> = { ")": "(", "]": "[" };

function endOfBalancedText(text: string): number {
  const depth: Record<string, number> = { "(": 0, "[": 0 };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char in depth) depth[char]!++;
    const opening = CLOSING[char];
    if (opening !== undefined && --depth[opening]! < 0) return i;
  }
  return text.length;
}

export function findLinks(line: string): TextLink[] {
  const links: TextLink[] = [];
  URL_START.lastIndex = 0;
  for (let match = URL_START.exec(line); match; match = URL_START.exec(line)) {
    const balanced = match[0].slice(0, endOfBalancedText(match[0]));
    URL_START.lastIndex = match.index + balanced.length;
    const url = balanced.replace(TRAILING_PUNCTUATION, "");
    if (/^(?:https?:\/\/|mailto:)./i.test(url)) links.push({ url, start: match.index });
  }
  return links;
}
