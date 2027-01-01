import type { OpenFile } from "./language-server";

const RUNE_MODULE = /\.svelte\.[jt]s$/;

/**
 * Svelte's runes, such as `$state`, are global, but the server only knows them once something imports the package. So this
 * adds an import behind a module such as `stopwatch.svelte.ts`. All places in its own text stay.
 */
export function withRunes({ path, content }: OpenFile): OpenFile {
  return { path, content: RUNE_MODULE.test(path) ? `${content}\ntype __Svelte = typeof import("svelte");` : content };
}
