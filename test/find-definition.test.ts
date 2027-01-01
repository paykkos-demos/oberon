import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findDefinition } from "../src/language/find-definition";
import { stopLanguageServer } from "../src/language/shared-server";
import { encodeMessage, MessageReader } from "../src/language/message-reader";

const MAIN = `import { greet, Box } from "./lib/greet";
import type { Props } from "./lib/greet";
const local = greet("a");
export async function run(props: Props) {
  // greet in a comment
  console.log("greet", local, props.name);
  return new Map([[1, local]]).delete(1);
}
export const view = <Box name="x" />;
`;
const GREET = `export interface Props { name: string }
export function greet(name: string) { return name; }
export const Box = (props: Props) => props.name;
`;

describe("findDefinition", () => {
  let root: string;
  let main: string;
  let greet: string;

  beforeAll(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-lsp-")));
    main = path.join(root, "main.tsx");
    greet = path.join(root, "lib/greet.ts");
    fs.mkdirSync(path.join(root, "lib"));
    fs.writeFileSync(main, MAIN);
    fs.writeFileSync(greet, GREET);
    fs.writeFileSync(path.join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { jsx: "preserve" } }));
  });
  afterAll(() => {
    stopLanguageServer();
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Look up the text after a marker, on its first or a later line. */
  const find = async (before: string, word: string, content = MAIN, others: Array<{ path: string; content: string }> = []) => {
    const at = content.indexOf(before + word) + before.length;
    expect(at).toBeGreaterThanOrEqual(before.length);
    const lines = content.slice(0, at).split("\n");
    const position = { line: lines.length - 1, character: lines.at(-1)!.length + 1 };
    const found = await findDefinition(root, [{ path: main, content }, ...others], main, position);
    return found && { file: path.basename(found.path), ...found.position, width: found.origin.end.character - found.origin.start.character };
  };

  it("finds functions, types, components and imported files", async () => {
    expect(await find("local = ", "greet")).toEqual({ file: "greet.ts", line: 1, character: 16, width: 5 });
    expect(await find("import { ", "greet")).toEqual({ file: "greet.ts", line: 1, character: 16, width: 5 });
    expect(await find("props: ", "Props")).toEqual({ file: "greet.ts", line: 0, character: 17, width: 5 });
    expect(await find("<", "Box")).toEqual({ file: "greet.ts", line: 2, character: 13, width: 3 });
    expect(await find("from ", '"./lib/greet"')).toEqual({ file: "greet.ts", line: 0, character: 0, width: 13 });
    expect(await find('"greet", ', "local")).toEqual({ file: "main.tsx", line: 2, character: 6, width: 5 });
  });

  it("finds what the language itself defines, even when it is named like a keyword", async () => {
    expect((await find("new ", "Map"))?.file).toMatch(/^lib\..+\.d\.ts$/);
    expect((await find("]).", "delete"))?.file).toMatch(/^lib\..+\.d\.ts$/);
  });

  it("ignores keywords, comments, strings and the definition itself", async () => {
    expect(await find("  ", "return")).toBeNull();
    expect(await find("export ", "async")).toBeNull();
    expect(await find("// ", "greet")).toBeNull();
    expect(await find('log("', "greet")).toBeNull();
    expect(await find("const ", "local")).toBeNull();
  });

  it("finds names inside template literals, but not in their text", async () => {
    const content = `${MAIN}const a = \`greet \${greet("b")} \${\`in \${local}\`}\n  \${ greet("c") }\`;\n`;
    expect(await find("${", "greet", content)).toMatchObject({ file: "greet.ts", line: 1, width: 5 });
    expect(await find("in ${", "local", content)).toMatchObject({ file: "main.tsx", line: 2, width: 5 });
    expect(await find("${ ", "greet", content)).toMatchObject({ file: "greet.ts", line: 1, width: 5 });
    expect(await find("`", "greet", content)).toBeNull();
  });

  it("uses unsaved text of every open tab", async () => {
    expect(await find("local = ", "greet", `\n\n${MAIN}`)).toMatchObject({ file: "greet.ts", line: 1 });
    const edited = [{ path: greet, content: `// one\n// two\n${GREET}` }];
    expect(await find("local = ", "greet", MAIN, edited)).toMatchObject({ file: "greet.ts", line: 3 });
    expect(await find("local = ", "greet")).toMatchObject({ file: "greet.ts", line: 1 });
  });

  it("starts again after it was stopped", async () => {
    const waiting = find("local = ", "greet");
    stopLanguageServer();
    expect(await waiting).toBeNull();
    expect(await find("local = ", "greet")).toMatchObject({ file: "greet.ts" });
  });

  it("never installs packages for a JavaScript project", async () => {
    const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-npm-")));
    const called = path.join(project, "npm-called");
    fs.mkdirSync(path.join(project, "bin"));
    fs.writeFileSync(path.join(project, "bin/npm"), `#!/bin/sh\ntouch "${called}"\nexit 1\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(project, "package.json"), '{"dependencies":{"lodash":"4"}}');
    const file = { path: path.join(project, "a.js"), content: 'require("lodash");\nfunction foo() {}\nfoo();\n' };
    fs.writeFileSync(file.path, file.content);
    const oldPath = process.env.PATH;
    process.env.PATH = `${path.join(project, "bin")}:${oldPath}`;
    try {
      const found = await findDefinition(project, [file], file.path, { line: 2, character: 1 });
      expect(found?.position).toEqual({ line: 1, character: 9 });
      await Bun.sleep(1500);
      expect(fs.existsSync(called)).toBe(false);
    } finally {
      process.env.PATH = oldPath;
      stopLanguageServer();
      fs.rmSync(project, { recursive: true, force: true });
    }
  });
});

describe("MessageReader", () => {
  it("puts messages together however they are cut", () => {
    const bytes = Buffer.from(encodeMessage({ id: 1, result: "日本" }) + encodeMessage({ id: 2 }));
    for (const size of [1, 7, 40, bytes.length]) {
      const seen: unknown[] = [];
      const reader = new MessageReader((message) => seen.push(message));
      for (let i = 0; i < bytes.length; i += size) reader.read(bytes.subarray(i, i + size));
      expect(seen).toEqual([{ jsonrpc: "2.0", id: 1, result: "日本" }, { jsonrpc: "2.0", id: 2 }]);
    }
  });
});
