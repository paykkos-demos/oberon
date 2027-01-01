/** What a script declares: a variable, several of them in a pattern, or imports. */
const DECLARATIONS =
  /\b(?:(?:const|let|var|function\*?|class|enum)\s+([\w$]+)|(?:const|let|var)\s*([{[][^=;]*[}\]])\s*=|import\s+([^'"]+?)\s+from\b)/g;

export const WORD = /[A-Za-z_$][\w$]*/g;

/** The names that a script declares anywhere. A few words that are no names can be among them, such as `as`. */
export function declaredNames(script: string): Set<string> {
  const names = new Set<string>();
  for (const [, name, pattern, imports] of script.matchAll(DECLARATIONS)) {
    for (const [word] of (name ?? pattern ?? imports).matchAll(WORD)) names.add(word);
  }
  return names;
}
