/** What the real language server knows about names, also in component files. */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findInfo } from "../src/language/find-info";
import { stopLanguageServer } from "../src/language/shared-server";
import { positionOf } from "../src/language/text-offsets";

const MAIN = `import { greet } from "./greet";
import Box from "./Box.vue";
export const user = { name: greet("a"), age: 1 };
export function load(id: number) { return new Map([[id, Box]]).delete(id); }
// greet in a comment
`;
const GREET = `/**
 * Says hello.
 * @param name Who to greet
 */
export function greet(name: string) { return name; }
`;
const CARD = `<script setup lang="ts">
import { greet } from "./greet";
import Box from "./Box.vue";
const title = greet("b");
</script>
<template>
  <Box v-slot="{ item }">{{ title }} {{ item }}</Box>
</template>
`;

describe("findInfo", () => {
  let root: string;
  beforeAll(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-info-")));
    fs.writeFileSync(path.join(root, "greet.ts"), GREET);
    fs.writeFileSync(path.join(root, "Box.vue"), "<template><slot /></template>\n");
    fs.writeFileSync(path.join(root, "tsconfig.json"), '{ "compilerOptions": { "strict": true, "module": "esnext", "moduleResolution": "bundler" } }');
  });
  afterAll(() => {
    stopLanguageServer();
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Asks for the word behind a marker. Returns the text of the range too. */
  const ask = async (content: string, name: string, before: string, word: string) => {
    const at = content.indexOf(before + word) + before.length;
    expect(at).toBeGreaterThanOrEqual(before.length);
    const file = path.join(root, name);
    const info = await findInfo(root, [{ path: file, content }], file, positionOf(content, at + 1));
    if (!info) return null;
    const { start, end } = info.range;
    return { ...info, range: content.split("\n")[start.line].slice(start.character, end.character) };
  };
  const inMain = (before: string, word: string) => ask(MAIN, "main.ts", before, word);
  const inCard = (before: string, word: string) => ask(CARD, "Card.vue", before, word);

  it("finds the definition of a function and its doc comment", async () => {
    const info = await inMain("name: ", "greet");
    expect(info).toMatchObject({ range: "greet", signature: "(alias) function greet(name: string): string" });
    expect(info?.docs).toContain("Says hello.");
    expect(info?.docs).toContain("*@param* `name` — Who to greet");
  });

  it("finds the types of variables, members and parameters", async () => {
    expect((await inMain("const ", "user"))?.signature).toBe("const user: {\n    name: string;\n    age: number;\n}");
    expect(await inMain(", ", "age")).toMatchObject({ signature: "(property) age: number", docs: "" });
    expect((await inMain("load(", "id"))?.signature).toBe("(parameter) id: number");
    expect((await inMain("]]).", "delete"))?.signature).toContain("delete(key: number): boolean");
  });

  it("knows nothing about keywords and comments", async () => {
    expect(await inMain("export ", "function")).toBeNull();
    expect(await inMain("{ ", "return")).toBeNull();
    expect(await inMain("// ", "greet")).toBeNull();
  });

  it("works in components, without what only the generated code says", async () => {
    expect((await inCard("= ", "greet"))?.docs).toContain("Says hello.");
    expect(await inCard("{{ ", "title")).toMatchObject({ range: "title", signature: "const title: string" });
    expect(await inCard("<", "Box")).toMatchObject({ range: "Box", signature: "(component) Box" });
    expect((await inMain("import ", "Box"))?.signature).toBe("(component) Box");
    expect(await inCard("{{ ", "item")).toBeNull();
    expect(await inCard("  <Box ", "v-slot")).toBeNull();
  });
});
