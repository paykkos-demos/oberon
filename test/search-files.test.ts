import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readFilePatterns } from "../src/search/file-patterns";
import { findMatches } from "../src/search/find-matches";
import { MAX_MATCHES, searchFiles, type FileMatches } from "../src/search/search-files";
import { searchExpression } from "../src/search/search-expression";
import { NO_SEARCH, type SearchOptions } from "../src/search/search-options";
import { createTempProject } from "./utils/temp-project";

const found = (text: string, options: Partial<SearchOptions>) =>
  findMatches(text, searchExpression({ ...NO_SEARCH, ...options }), 100).map((match) => match.text);

describe("Search expression", () => {
  it("takes the query literally and ignores case, unless told otherwise", () => {
    expect(found("a.b A.B axb", { query: "a.b" })).toEqual(["a.b", "A.B"]);
    expect(found("a.b A.B axb", { query: "a.b", matchCase: true })).toEqual(["a.b"]);
    expect(found("a.b A.B axb", { query: "a.b", useRegExp: true })).toEqual(["a.b", "A.B", "axb"]);
    expect(found("x/y [z] $1", { query: "/y [z] $" })).toEqual(["/y [z] $"]);
  });

  it("matches whole words, also with accents and next to punctuation", () => {
    expect(found("row rows arrow row_1 (row)", { query: "row", matchWord: true })).toEqual(["row", "row"]);
    expect(found("über überall", { query: "über", matchWord: true })).toEqual(["über"]);
    expect(found("foo(bar) xfoo(", { query: "foo(", matchWord: true })).toEqual(["foo("]);
    expect(found("cat cats dog", { query: "cat|dog", matchWord: true, useRegExp: true })).toEqual(["cat", "dog"]);
  });

  it("allows needless escapes, skips empty matches and reports broken expressions", () => {
    expect(found('a-b "c"', { query: '\\-|\\"', useRegExp: true })).toEqual(["-", '"', '"']);
    expect(found("baab", { query: "a*", useRegExp: true })).toEqual(["aa"]);
    for (const query of ["(", ")", "a)(b", "["]) {
      expect(() => searchExpression({ ...NO_SEARCH, query, useRegExp: true })).toThrow("Invalid regular expression");
    }
  });
});

describe("findMatches", () => {
  it("gives the place of each match, and never spans lines", () => {
    const text = "one\r\n\ttwo one\none";
    const places = findMatches(text, /one/g, 100).map(({ line, character, length }) => [line, character, length]);
    expect(places).toEqual([[0, 0, 3], [1, 5, 3], [2, 0, 3]]);
    expect(findMatches(text, /one\s+two/g, 100)).toEqual([]);
    expect(findMatches(text, /^one$/g, 100)).toHaveLength(2);
    expect(findMatches(text, /one/g, 2)).toHaveLength(2);
  });

  it("shortens the line before the match, and drops its indent", () => {
    const [near] = findMatches("\t  const a\t= hit;", /hit/g, 1);
    expect([near.before, near.text, near.after]).toEqual(["const a = ", "hit", ";"]);
    const [far] = findMatches(`${"x".repeat(50)}hit${"y".repeat(500)}`, /hit/g, 1);
    expect(far.before).toBe(`…${"x".repeat(19)}`);
    expect(far.after).toHaveLength(200);
  });
});

describe("File patterns", () => {
  const matching = (text: string, ...paths: string[]) => paths.filter(readFilePatterns(text).matches);

  it("count at any depth and for whole folders", () => {
    const paths = ["a.ts", "src/b.ts", "src/c.tsx", "lib/src/d.md"];
    expect(matching("*.ts", ...paths)).toEqual(["a.ts", "src/b.ts"]);
    expect(matching("*.{ts,tsx}", ...paths)).toEqual(["a.ts", "src/b.ts", "src/c.tsx"]);
    expect(matching("src", ...paths)).toEqual(["src/b.ts", "src/c.tsx", "lib/src/d.md"]);
    expect(matching("./src/", ...paths)).toEqual(["src/b.ts", "src/c.tsx"]);
    expect(matching("**/*.md , a.ts,", ...paths)).toEqual(["a.ts", "lib/src/d.md"]);
    expect(matching("lib\\src", ...paths)).toEqual(["lib/src/d.md"]);
    expect(matching("./", ...paths)).toEqual(paths);
  });

  it("can be empty or broken", () => {
    expect(readFilePatterns(" , ").isEmpty).toBe(true);
    expect(() => readFilePatterns("[z-a]")).toThrow("Invalid file pattern: [z-a]");
  });
});

describe("searchFiles", () => {
  let project: string;
  const write = (name: string, content: string | Uint8Array) => {
    const file = path.join(project, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const search = (options: Partial<SearchOptions>, openFiles: { path: string; content: string }[] = []) =>
    [...searchFiles({ root: project, options: { ...NO_SEARCH, query: "needle", ...options }, openFiles })].filter(
      (each): each is FileMatches => each !== null,
    );
  const names = (options: Partial<SearchOptions> = {}) =>
    search(options).map(({ folder, name }) => (folder ? `${folder}/${name}` : name));

  beforeAll(() => {
    project = createTempProject();
    write(".gitignore", "*.log\ndist/\nnode_modules/\n");
    for (const name of ["top.ts", "src/b.ts", "src/deep/a.md", ".github/ci.yml", "x.log", "dist/out.js"]) {
      write(name, "a needle\n");
    }
    for (const name of ["node_modules/pkg/index.js", "node_modules/pkg/node_modules/sub/index.js"]) write(name, "needle");
    write("image.bin", new Uint8Array([0, ...Buffer.from("needle")]));
    fs.symlinkSync(project, path.join(project, "src/loop"));
  });
  afterAll(() => fs.rmSync(project, { recursive: true, force: true }));

  it("goes through the files in the order of the tree, without ignored and binary ones", () => {
    expect(names()).toEqual([".github/ci.yml", "src/deep/a.md", "src/b.ts", "top.ts"]);
  });

  it("searches ignored files only when a pattern to include names them", () => {
    const packages = ["node_modules/pkg/node_modules/sub/index.js", "node_modules/pkg/index.js"];
    expect(names({ include: "node_modules" })).toEqual(packages);
    expect(names({ include: "./node_modules/pkg/*.js" })).toEqual(packages.slice(1));
    expect(names({ include: "*.js" })).toEqual([]);
    expect(names({ include: "dist, x.log" })).toEqual(["dist/out.js", "x.log"]);
  });

  it("limits the search with both kinds of patterns", () => {
    expect(names({ include: "*.ts" })).toEqual(["src/b.ts", "top.ts"]);
    expect(names({ include: "src", exclude: "deep" })).toEqual(["src/b.ts"]);
    expect(names({ exclude: "*.md, .github" })).toEqual(["src/b.ts", "top.ts"]);
  });

  it("skips node_modules outside of git too", () => {
    fs.renameSync(path.join(project, ".git"), path.join(project, "git-off"));
    try {
      expect(names({ include: "*.js, *.log" })).toEqual(["dist/out.js", "x.log"]);
    } finally {
      fs.renameSync(path.join(project, "git-off"), path.join(project, ".git"));
    }
    expect(spawnSync("git", ["status"], { cwd: project }).status).toBe(0);
  });

  it("uses the text of open tabs, and stops at the limit", () => {
    const open = { path: path.join(project, "top.ts"), content: "nothing\nneedle needle" };
    const [file] = search({ include: "top.ts" }, [open]);
    expect(file.matches.map((match) => match.line)).toEqual([1, 1]);
    const many = { ...open, content: "needle\n".repeat(MAX_MATCHES + 5) };
    expect(search({ include: "top.ts" }, [many])[0].matches).toHaveLength(MAX_MATCHES);
  });
});
