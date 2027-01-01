/** Suggestions from the real language server, in TypeScript and in component files. */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rankSuggestions } from "../src/editor/rank-suggestions";
import { findSuggestions } from "../src/language/find-suggestions";
import type { OpenFile } from "../src/language/language-server";
import { stopLanguageServer } from "../src/language/shared-server";

/** Stand-ins for the types of the packages, which the tests do not install. */
const FILES = {
  "node_modules/vue/package.json": '{"name":"vue","types":"index.d.ts"}',
  "node_modules/vue/index.d.ts":
    "export declare function watchThing(): void;\nexport interface Ref<T = any> { value: T }\nexport declare function ref<T>(value: T): Ref<T>;\ndeclare global { function defineProps<T>(): T }\n",
  "node_modules/svelte/package.json": '{"name":"svelte","types":"index.d.ts"}',
  "node_modules/svelte/ambient.d.ts": "declare function $state<T>(initial: T): T;\n",
  "node_modules/svelte/index.d.ts": '/// <reference path="./ambient.d.ts" />\n' + "export declare function mountThing(): void;\nexport interface Writable<T> { subscribe(run: (value: T) => void): () => void }\n",
  "node_modules/astro/package.json": '{"name":"astro","types":"index.d.ts"}',
  "node_modules/astro/index.d.ts": "export interface AstroGlobal<P = any> { props: P }\n",
  "node_modules/react/package.json": '{"name":"react","types":"index.d.ts"}',
  "node_modules/react/index.d.ts": "export declare function useThing(): void;\n",
  "node_modules/solid-js/package.json": '{"name":"solid-js","types":"index.d.ts"}',
  "node_modules/solid-js/index.d.ts": "export declare function createThing(): void;\n",
  "node_modules/@tools/vue-things/package.json": '{"name":"@tools/vue-things","types":"index.d.ts"}',
  "node_modules/@tools/vue-things/index.d.ts": "export declare function queryThing(): void;\n",
  "src/uses.ts": 'import "vue"; import "svelte"; import "react"; import "solid-js"; import "@tools/vue-things";\n',
  "src/vue/own.ts": "export const ownThing = 1;\n",
  "src/react/tsconfig.json": '{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "react" } }',
  "tsconfig.json": '{ "compilerOptions": { "strict": true, "jsx": "preserve", "module": "esnext", "moduleResolution": "bundler" } }',
  "src/data.ts":
    'export interface User { name: string; age?: number }\nexport const users: User[] = [];\nexport const person: import("svelte").Writable<User> = null!;\nexport const Card = (props: { title: string; "data-id"?: string }) => props.title;\n',
  "src/Panel.vue": "<template><slot /></template>\n",
};

describe("findSuggestions", () => {
  let root: string;

  beforeAll(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-suggest-")));
    for (const [name, content] of Object.entries(FILES)) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
  });
  afterAll(() => {
    stopLanguageServer();
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Asks at the `|`, which is not part of the text. Accepting replaces it with the first match. */
  const ask = async (name: string, marked: string, trigger?: string, others: OpenFile[] = []) => {
    const caret = marked.indexOf("|");
    const content = marked.slice(0, caret) + marked.slice(caret + 1);
    const file = path.join(root, "src", name);
    const found = await findSuggestions(root, [{ path: file, content }, ...others], file, caret, trigger);
    const items = found ? rankSuggestions(found.items, content, caret) : [];
    return {
      labels: items.map(({ label }) => label),
      accept: async (label = items[0]?.label) => {
        const item = items.find((each) => each.label === label);
        if (!item) return null;
        const word = { start: item.from, end: caret, text: item.insertText };
        const edits = [...(await found!.findImports(item)), word].sort((a, b) => b.start - a.start || b.end - a.end);
        return edits.reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), content);
      },
    };
  };
  const labels = async (...question: Parameters<typeof ask>) => (await ask(...question)).labels;

  it("finds members, props, names in imports and files", async () => {
    expect(await labels("a.ts", 'import { users } from "./data";\nusers[0].|', ".")).toEqual(["age?", "name"]);
    expect(await labels("a.tsx", 'import { Card } from "./data";\n<Card ti|')).toEqual(["title"]);
    expect(await labels("a.ts", 'import { us| } from "./data";')).toEqual(["users", "User"]);
    expect(await labels("a.ts", 'import { users } from "./da|";')).toEqual(["data"]);
    expect(await labels("a.ts", 'declare function go(way: "left"); go("|");', '"')).toEqual(["left"]);
  });

  it("replaces more than the word where the code needs it", async () => {
    const optional = await ask("a.ts", "declare const a: { b?: { c: number } };\na.b.|", ".");
    expect(await optional.accept()).toBe("declare const a: { b?: { c: number } };\na.b?.c");
  });

  it("finds nothing in comments, in plain strings and for new names", async () => {
    expect(await labels("a.ts", "// us|")).toEqual([]);
    expect(await labels("a.ts", 'const a = "us|";')).toEqual([]);
    expect(await labels("a.ts", "const us|")).toEqual([]);
    expect(await labels("a.ts", "const a = |", " ")).toEqual([]);
  });

  it("adds imports, also to those that are there", async () => {
    const first = await ask("a.ts", "user|");
    expect(await first.accept("users")).toBe('import { users } from "./data";\n\nusers');
    const next = await ask("a.ts", 'import { Card } from "./data";\nCard;\nusers|');
    expect(await next.accept()).toBe('import { Card, users } from "./data";\nCard;\nusers');
  });

  it("finds props and variables in Vue's template, without the unfinished name itself", async () => {
    const script = '<script setup lang="ts">\nconst total = 1;\ndefineProps<{ title: string; tone: number }>();\n</script>\n';
    const found = await labels("A.vue", `${script}<template>{{ to| }}</template>`);
    expect(found.slice(0, 2)).toEqual(["tone", "total"]);
    expect(found).not.toContain("to");
    expect(found.filter((label) => label.startsWith("__"))).toEqual([]);
    expect(await labels("A.vue", `${script}<template>{{ ti| }}</template>`)).toContain("title");
    expect(await labels("A.vue", "<template><p>hello us|</p></template>")).toEqual([]);
  });

  it("imports components by their usual name", async () => {
    // The server knows a component once an open file imports it.
    const other = { path: path.join(root, "src/b.ts"), content: 'import "./Panel.vue";\n' };
    const found = await ask("A.vue", '<script setup lang="ts">\nconst a = 1;\n</script>\n<template><Pan|</template>\n', undefined, [other]);
    expect(await found.accept("Panel")).toBe(
      '<script setup lang="ts">\nimport Panel from "./Panel.vue";\nconst a = 1;\n</script>\n<template><Panel</template>\n',
    );
    const known = await labels("A.vue", '<script setup lang="ts">\nimport Panel from "./Panel.vue";\n</script>\n<template><Pan|</template>\n');
    expect(known.filter((label) => label.startsWith("Panel"))).toEqual(["Panel"]);
  });

  it("works in Svelte, Astro and MDX", async () => {
    const svelte = '<script lang="ts">\n  import { person } from "./data";\n</script>\n';
    expect(await labels("A.svelte", `${svelte}<p>{$person.|}</p>`, ".")).toEqual(["age?", "name"]);
    expect(await labels("A.astro", '---\nimport { users } from "./data";\n---\n{users.map((u) => <b>{u.n|}</b>)}\n')).toEqual(["name"]);
    expect(await labels("A.mdx", 'import { users } from "./data";\n\n# {users[0].n|}\n')).toEqual(["name"]);
    expect(await labels("A.mdx", "Some us|\n")).toEqual([]);
  });

  it("puts imports into the script of a component", async () => {
    const accept = async (name: string, marked: string) => (await ask(name, marked)).accept("users");
    expect(await accept("A.svelte", '<script lang="ts">\n  let a = 1;\n</script>\n{users|}')).toBe(
      '<script lang="ts">\n  import { users } from "./data";\n  let a = 1;\n</script>\n{users}',
    );
    expect(await accept("A.astro", "---\nconst a = 1;\n---\n{users|}")).toBe('---\nimport { users } from "./data";\nconst a = 1;\n---\n{users}');
    expect(await accept("A.astro", "<script>\n  users|\n</script>")).toBe('<script>\n  import { users } from "./data";\n  users\n</script>');
    // Without a script, there is no place for an import.
    expect(await accept("A.svelte", "{users|}")).toBeNull();
  });

  it("suggests Svelte's runes and stores", async () => {
    expect(await labels("watch.svelte.ts", "export class Watch {\n  seconds = $st|\n}\n")).toEqual(["$state"]);
    expect(await labels("watch.svelte.ts", "type A = __Sv|")).toEqual([]);
    const script = (line: string) => `<script lang="ts">\n  import { person, users } from "./data";\n  ${line}\n</script>\n<p>x</p>\n`;
    expect(await labels("A.svelte", script("const name = $per|"))).toContain("$person");
    const stores = await labels("A.svelte", `${script("")}{$|}`);
    expect(stores).toContain("$person");
    expect(stores).not.toContain("$users");
  });

  it("does not suggest the unfinished word itself in JavaScript", async () => {
    expect(await labels("a.js", "const other = 1;\nothe|")).toEqual(["other"]);
  });

  it("offers no imports from packages of other frameworks", async () => {
    const things = async (name: string, marked: string) => (await labels(name, marked)).filter((label) => label.endsWith("Thing")).sort();
    const script = '<script lang="ts">\n  Thing|\n</script>\n';
    const all = ["createThing", "mountThing", "ownThing", "queryThing", "useThing", "watchThing"];
    expect(await things("A.svelte", script)).toEqual(["mountThing", "ownThing"]);
    expect(await things("watch.svelte.ts", "Thing|")).toEqual(["mountThing", "ownThing"]);
    expect(await things("A.vue", script)).toEqual(["ownThing", "queryThing", "watchThing"]);
    expect(await things("A.astro", "---\nThing|\n---\n")).toEqual(all);
    // Code without an own ending follows its imports, and JSX also the configuration. Here, `react` is a project of its own.
    expect(await things("a.ts", "Thing|")).toEqual(all);
    expect(await things("a.ts", 'import "svelte";\nThing|')).toEqual(["mountThing", "ownThing"]);
    expect(await things("view.tsx", 'import "solid-js";\nThing|')).toEqual(["createThing", "ownThing"]);
    expect(await things("react/a.tsx", "Thing|")).toEqual(["useThing"]);
    expect(await things("react/b.tsx", "/** @jsxImportSource solid-js */\nThing|")).toEqual(["createThing"]);
    // What a file imports already is wanted in it.
    expect(await things("B.svelte", '<script lang="ts">\n  import "vue";\n  Thing|\n</script>\n')).toEqual([
      "mountThing", "ownThing", "queryThing", "watchThing",
    ]);
  });
});
