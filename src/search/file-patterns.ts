import { compileGlob, splitAlternatives } from "../shared/glob";

export interface FilePatterns {
  isEmpty: boolean;
  matches: (relPath: string) => boolean;
  /** Whether a pattern contains exactly this name, without wildcards. */
  names: (name: string) => boolean;
}

function globsFor(pattern: string): string[] {
  const isFromRoot = /^\.?\//.test(pattern) || pattern === ".";
  const path = pattern.replace(/^(\.?\/|\*\*\/)+/, "").replace(/\/+$/, "");
  if (path === "" || path === ".") return ["**"];
  const start = isFromRoot ? path : `**/${path}`;
  return [start, `${start}/**`];
}

/**
 * Reads patterns such as `*.ts, src/app`. As in VS Code, a pattern counts at any depth and also for
 * everything in a folder. With `./` in front, it starts at the open folder.
 */
export function readFilePatterns(text: string): FilePatterns {
  const patterns = splitAlternatives(text.replaceAll("\\", "/")).map((part) => part.trim()).filter(Boolean);
  const names = new Set(patterns.flatMap((pattern) => pattern.split("/")));
  let expressions: RegExp[];
  try {
    expressions = patterns.flatMap(globsFor).map(compileGlob);
  } catch {
    throw new Error(`Invalid file pattern: ${text.trim()}`);
  }
  return {
    isEmpty: patterns.length === 0,
    matches: (relPath) => expressions.some((expression) => expression.test(relPath)),
    names: (name) => names.has(name),
  };
}
