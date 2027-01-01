import type { Part } from "./parts";
import type { EmbeddedCode } from "./scan-template";
import type { TagName } from "./tags";

interface Range {
  start: number;
  end: number;
}

/** What a file with markup consists of, in order. The language server needs it to understand Vue and Svelte. */
export type MarkupEvent =
  | { type: "open"; tag: TagName }
  /** `value` is what is between the quotes. */
  | { type: "attribute"; start: number; end: number; hasValue: boolean; value: Range | null }
  /** After the attributes of an opening tag. */
  | { type: "children"; tag: TagName }
  | { type: "close"; tag: TagName }
  /** The code in Vue's `{{ }}` or Svelte's `{ }`. */
  | { type: "expression"; start: number; end: number }
  /** A tag of Svelte such as `{#each items as item}`. `word` is `#each`, and the range is the code behind it. */
  | { type: "block"; word: string; start: number; end: number };

export interface Markup {
  parts: Part[];
  tags: TagName[];
  embedded: EmbeddedCode[];
  events: MarkupEvent[];
}
