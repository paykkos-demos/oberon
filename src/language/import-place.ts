import { extname } from "node:path";
import type { GeneratedFile } from "./component-files";

const SCRIPT = /<script(?=[\s>])((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const FRONTMATTER = /^---[^\S\n]*\n/;
const ASTRO_SCRIPT = /\.script\d+\.tsx?$/;
const WHOLE_FRONTMATTER = /^---[^\S\n]*\n(?:[\s\S]*?\n)?---[^\S\n]*\n/;

/** Where the first import of a component goes, or null if it has no script yet. */
export function importPlace({ path, origin, code }: GeneratedFile): number | null {
  const { source } = code;
  const ending = extname(origin).toLowerCase();
  let place: number | null;
  if (ending === ".mdx") return WHOLE_FRONTMATTER.exec(source)?.[0].length ?? 0;
  // A `<script>` of Astro is a file of its own, which starts with that script.
  if (ASTRO_SCRIPT.test(path)) place = code.sourceStart;
  else if (ending === ".astro") place = FRONTMATTER.exec(source)?.[0].length ?? null;
  else {
    const scripts = [...source.matchAll(SCRIPT)];
    // Names of a `module` script can be used everywhere too, but the other one is the usual place.
    const script = scripts.find(([, attributes]) => !/\bmodule\b/.test(attributes)) ?? scripts[0];
    place = script ? script.index + script[0].length : null;
  }
  return place !== null && source[place] === "\n" ? place + 1 : place;
}
