/** Definitions in Vue, Svelte, Astro and MDX files, from the real language server. */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findDefinition } from "../src/language/find-definition";
import { stopLanguageServer } from "../src/language/shared-server";

/** Stand-ins for the types of the packages, which the tests do not install. */
const VUE_TYPES = `
declare const mark: unique symbol;
export interface Ref<T = any> { value: T; [mark]: true }
export declare function ref<T>(value: T): Ref<T>;
export declare function defineComponent<P, D, M>(options: {
  props?: P; data?(): D; methods?: M & ThisType<D & M>; [other: string]: any;
}): new () => { [K in keyof P]: any } & D & M;
declare global { function defineProps<T>(): T; function withDefaults<T>(props: T, defaults: object): T }
`;
const SVELTE_TYPES = `
export interface Writable<T> { subscribe(run: (value: T) => void): () => void }
declare global { function $state<T>(value: T): T; function $props(): any }
`;
const DATA = `export interface User { name: string }
export const users: User[] = [];
export const load = async (): Promise<User> => users[0];
export const user: import("svelte").Writable<User> = null!;
`;
const FILES = {
  "node_modules/vue/package.json": '{"name":"vue","types":"index.d.ts"}',
  "node_modules/vue/index.d.ts": VUE_TYPES,
  "node_modules/svelte/package.json": '{"name":"svelte","types":"index.d.ts"}',
  "node_modules/svelte/index.d.ts": SVELTE_TYPES,
  "node_modules/astro/package.json": '{"name":"astro","types":"index.d.ts"}',
  "node_modules/astro/index.d.ts": "export interface AstroGlobal<P = any> { props: P }\n",
  "tsconfig.json": '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
  "tsconfig.app.json": '{ "compilerOptions": { /* alias */ "strict": true, "jsx": "preserve", "module": "esnext", "moduleResolution": "bundler", "paths": { "@/*": ["./src/*"] } }, "include": ["src"] }',
  "src/data.ts": DATA,
  "src/Box.vue": "<template><slot /></template>\n",
  "src/Card.svelte": '<script module lang="ts">\n  export const sizes = [1];\n</script>\n',
  "src/Timer.svelte": "<b>x</b>\n",
  "src/Timer.svelte.ts": "export const tick = 1;\n",
  "src/Page.astro": "<p />\n",
  "src/ui/index.ts": 'export { default as Button } from "./button.svelte";\n',
  "src/ui/button.svelte": "<button />\n",
};

describe("Definitions in component files", () => {
  let root: string;

  beforeAll(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-components-")));
    for (const [name, content] of Object.entries(FILES)) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
  });
  afterAll(() => {
    stopLanguageServer();
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Looks up the name marked with `|` in front, as `file:line word`. The mark is not part of the text. */
  const find = async (name: string, marked: string) => {
    const at = marked.indexOf("|");
    const content = marked.slice(0, at) + marked.slice(at + 1);
    const before = content.slice(0, at).split("\n");
    const file = path.join(root, "src", name);
    const position = { line: before.length - 1, character: before.at(-1)!.length };
    const found = await findDefinition(root, [{ path: file, content }], file, position);
    if (!found) return null;
    const origin = content.split("\n")[found.origin.start.line].slice(found.origin.start.character, found.origin.end.character);
    return `${path.relative(path.join(root, "src"), found.path)}:${found.position.line + 1} ${origin}`;
  };
  /** Looks up each `[before, name]` in the same text. */
  const findAll = async (name: string, text: string, places: Array<[before: string, word: string]>) => {
    const found: Array<string | null> = [];
    for (const [before, word] of places) {
      const at = text.indexOf(before + word) + before.length;
      expect(at, before + word).toBeGreaterThanOrEqual(before.length);
      found.push(await find(name, `${text.slice(0, at)}|${text.slice(at)}`));
    }
    return found;
  };

  it("opens the component behind an import, also by an alias and through an index", async () => {
    expect(await find("a.ts", 'import Box from "./Box.vue";\n|Box;')).toBe("Box.vue:1 Box");
    expect(await find("a.ts", 'import Box from "|@/Box.vue";')).toBe('Box.vue:1 "@/Box.vue"');
    expect(await find("page.tsx", 'import Page from "@/Page.astro";\nconst a = <|Page />;')).toBe("Page.astro:1 Page");
    expect(await find("a.ts", 'import { sizes } from "./Card.svelte";\n|sizes;')).toBe("Card.svelte:2 sizes");
    expect(await find("a.ts", 'import { Button } from "./ui";\n|Button;')).toBe("ui/button.svelte:1 Button");
    expect(await find("a.ts", 'import { tick } from "./Timer.svelte";\n|tick;')).toBe("Timer.svelte.ts:1 tick");
    expect(await find("Timer.svelte", "<script>\nlet a = 1;\n</script>\n{|a}")).toBe("Timer.svelte:2 a");
  });

  it("follows the template of Vue to its script, props and refs", async () => {
    const text = `<script setup lang="ts" generic="T extends User">
import { ref } from "vue";
import { users, type User } from "./data";
import BigBox from "./Box.vue";
const first = ref(users[0]);
const all = ref(users);
const vFocus = {};
withDefaults(defineProps<{
  label: string;
  owner: User;
}>(), {});
function save() {}
</script>
<template>
  <BigBox v-for="(one, index) in all" :key="one.name" @click="save(); first = one" v-focus>
    {{ label }} {{ owner.name }} {{ first.name }} {{ index }} text
  </BigBox>
  <big-box v-slot="{ item }" :label :class="{ a: label }">{{ item }}</big-box>
</template>`;
    expect(
      await findAll("a.vue", text, [
        ["<", "BigBox"], ["</", "BigBox"], ["<", "big-box"], ["in ", "all"], ['key="', "one"], ["one.", "name"], ['click="', "save"],
        ["", "v-focus"], ["{{ ", "label"], ["{{ ", "owner"], ["owner.", "name"], ["{{ ", "first"], ["first.", "name"], ["{{ ", "index"],
        ["{{ ", "item"], [" :", "label"], ["a: ", "label"], ["extends ", "User"], ["}} ", "text"],
      ]),
    ).toEqual([
      "Box.vue:1 BigBox", "Box.vue:1 BigBox", "Box.vue:1 big-box", "a.vue:6 all", "a.vue:15 one", "data.ts:1 name", "a.vue:12 save",
      "a.vue:7 v-focus", "a.vue:9 label", "a.vue:10 owner", "data.ts:1 name", "a.vue:5 first", "data.ts:1 name", "a.vue:15 index",
      "a.vue:18 item", "a.vue:9 label", "a.vue:9 label", "data.ts:1 User", null,
    ]);
  });

  it("follows the template of Vue to the options of a component", async () => {
    const text = `<script>
export default {
  props: { label: String },
  data() { return { count: 1 }; },
  methods: {
    save() {},
  },
};
</script>
<template><p @click="save">{{ count }} {{ label }}</p></template>`;
    expect(await findAll("a.vue", text, [['"', "save"], ["{{ ", "count"], ["{{ ", "label"]])).toEqual(["a.vue:6 save", "a.vue:4 count", "a.vue:3 label"]);
  });

  it("follows the template of Svelte through its blocks", async () => {
    const text = `<script lang="ts">
  import { users, load, user } from "./data";
  import Card from "./Card.svelte";
  import { fade } from "./motion";
  let { label } = $props();
  let count = $state(1);
  $: double = count * 2;
</script>
{#each users as { name }, index (name)}
  <Card on:click={() => count++} title="a {label}">{index}</Card>
{:else}
  {double}
{/each}
{#await load()}
  wait
{:then result}
  {result.name}
{:catch problem}
  {problem}
{/await}
{#if $user.name}{@const size = count}<p use:fade>{size}</p>{/if}
{#snippet row(cell)}{cell}{/snippet}
{@render row(1)}
<input bind:count />`;
    expect(
      await findAll("a.svelte", text, [
        ["#each ", "users"], ["(", "name)}".slice(0, 4)], ["<", "Card"], ["</", "Card"], ["() => ", "count"], ["a {", "label"], [">{", "index"],
        ["{", "double"], ["{#await ", "load"], ["{", "result"], ["result.", "name"], ["{", "problem"], ["#if ", "$user"], ["$user.", "name"],
        ["size = ", "count"], ["{", "size"], ["use:", "fade"], [")}{", "cell"], ["@render ", "row"], ["bind:", "count"],
      ]),
    ).toEqual([
      "data.ts:2 users", "a.svelte:9 name", "Card.svelte:1 Card", "Card.svelte:1 Card", "a.svelte:6 count", "a.svelte:5 label", "a.svelte:9 index",
      "a.svelte:7 double", "data.ts:3 load", "a.svelte:16 result", "data.ts:1 name", "a.svelte:18 problem", "data.ts:4 $user", "data.ts:1 name",
      "a.svelte:6 count", "a.svelte:21 size", "a.svelte:4 fade", "a.svelte:22 cell", "a.svelte:22 row", "a.svelte:6 count",
    ]);
  });

  it("follows the template of Astro to its frontmatter, and keeps scripts apart", async () => {
    const text = `---
import { users } from "./data";
import Box from "./Box.vue";
import Card from "./Card.svelte";
interface Props { label: string }
const { label } = Astro.props;
const count = 1;
if (!label) return;
---
<!doctype html>
<meta charset="utf-8">
<ul>
  <li>it's
  {users.map((one) => <li class={one.name}><br>{one.name} \`x\`</li>)}
  {/* note */}{label && <Box client:load {...users} a=\`b \${count}\`>{count}</Box>}
</ul>
<Card {label} />
<script>
  const count = 2;
  class Part {}
  new Part(count);
</script>`;
    expect(
      await findAll("a.astro", text, [
        ["{", "users"], ["class={", "one"], ["<br>{", "one"], ["<br>{one.", "name"], ["note */}{", "label"], ["<", "Box"], ["</", "Box"], ["...", "users"],
        ["b ${", "count"], [">{", "count"], ["<", "Card"], ["<Card {", "label"], ["Part(", "count"], ["new ", "Part"], ["Astro.", "props"],
      ]),
    ).toEqual([
      "data.ts:2 users", "a.astro:14 one", "a.astro:14 one", "data.ts:1 name", "a.astro:6 label", "Box.vue:1 Box", "Box.vue:1 Box", "data.ts:2 users",
      "a.astro:7 count", "a.astro:7 count", "Card.svelte:1 Card", "a.astro:6 label", "a.astro:19 count", "a.astro:20 Part",
      "../node_modules/astro/index.d.ts:1 props",
    ]);
  });

  it("finds components and values in MDX, but nothing in its text and code", async () => {
    const text = `---
title: x
---
import Box from "./Box.vue"
import { users } from "./data"

export const count = users.length

# Count {count}

- a <Box id={count}>count **{users[0].name}**</Box>

\`{count}\`
`;
    expect(
      await findAll("a.mdx", text, [["Count {", "count"], ["<", "Box"], ["</", "Box"], ["id={", "count"], ["].", "name"], [">", "count"], ["`{", "count"], ["= ", "users"]]),
    ).toEqual(["a.mdx:7 count", "Box.vue:1 Box", "Box.vue:1 Box", "a.mdx:7 count", "data.ts:1 name", null, null, "data.ts:2 users"]);
  });
});
