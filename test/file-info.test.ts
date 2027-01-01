import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { permissionText, readFileInfo } from "../src/file-tree/file-info";
import { fileType } from "../src/file-tree/file-type";
import { folderSize } from "../src/file-tree/folder-size";
import { infoDetails } from "../src/file-tree/info-details";
import { sizeText } from "../src/shared/size-text";
import { createTempProject } from "./utils/temp-project";

const stats = (kind: "file" | "folder" | "link" | "pipe") => ({
  isFile: () => kind === "file",
  isDirectory: () => kind === "folder",
  isSymbolicLink: () => kind === "link",
});
const ignore = () => {};

describe("The details of files and folders", () => {
  let project: string;
  const at = (name: string) => path.join(project, name);

  beforeEach(() => {
    project = createTempProject();
  });
  afterEach(() => fs.rmSync(project, { recursive: true }));

  it("names the type", () => {
    const names = ["a.ts", "b.svelte", "c.PNG", "d.svg", "e.lock", "LICENSE", ".gitignore"];
    expect(names.map((name) => fileType(`/x.y/${name}`, stats("file")))).toEqual([
      "TypeScript file", "Svelte file", "PNG picture", "SVG picture", "LOCK file", "File", "File",
    ]);
    expect((["folder", "link", "pipe"] as const).map((kind) => fileType("/a.ts", stats(kind)))).toEqual(["Folder", "Link", "Special file"]);
  });

  it("shortens sizes", () => {
    expect([0, 1023, 1024, 1536 * 1024, 3 * 1024 ** 3].map(sizeText)).toEqual(["0 B", "1023 B", "1.0 KB", "1.5 MB", "3.0 GB"]);
  });

  it("writes permissions as the system knows them", () => {
    expect([0o100644, 0o40755, 0o100000].map((mode) => permissionText(mode, "linux"))).toEqual([
      "rw-r--r-- (644)", "rwxr-xr-x (755)", "--------- (000)",
    ]);
    expect([0o100666, 0o100444].map((mode) => permissionText(mode, "win32"))).toEqual(["Read and write", "Read only"]);
  });

  it("reads a link, not what it points to", () => {
    fs.symlinkSync("missing.txt", at("link"));
    expect(readFileInfo(at("link"))).toMatchObject({ type: "Link", linkTarget: "missing.txt" });
  });

  it("adds up a folder with hidden files, but does not follow links", async () => {
    fs.writeFileSync(at("alpha/.hidden"), "12345");
    fs.symlinkSync(project, at("alpha/inner/loop"));
    const bytes = ["alpha/.hidden", "alpha/one.ts", "alpha/inner/deep.ts", "alpha/inner/loop"]
      .reduce((sum, name) => sum + fs.lstatSync(at(name)).size, 0);
    const size = await folderSize(at("alpha"), new AbortController().signal, ignore);
    expect(size).toEqual({ bytes, files: 4, folders: 1, unreadable: 0 });
  });

  it("says what it could not read, and stops with the signal", async () => {
    expect((await folderSize(at("missing"), new AbortController().signal, ignore)).unreadable).toBe(1);
    expect((await folderSize(project, AbortSignal.abort(), ignore)).files).toBe(0);
  });

  it("lists the rows, without those that do not apply", () => {
    const date = new Date(2027, 0, 5, 21, 7);
    const info = { type: "Folder", size: null, changed: date, created: null, permissions: "rwx", linkTarget: null };
    const content = { bytes: 2048, files: 1200, folders: 1, unreadable: 2 };
    expect(infoDetails({ path: "/a/b", info, content, isComplete: false, picture: null })).toEqual([
      ["Location", "/a"],
      ["Size", "2.0 KB (2,048 bytes), counting…"],
      ["Contains", "1,200 files, 1 folder"],
      ["Not counted", "2 items that cannot be read"],
      ["Changed", "5 January 2027 at 21:07"],
      ["Permissions", "rwx"],
    ]);
    const file = { ...info, size: 1, created: date, linkTarget: "../c" };
    const rows = infoDetails({ path: "/a/b", info: file, content: null, isComplete: true, picture: { width: 4, height: 3 } });
    expect(rows.map(([label]) => label)).toEqual(["Location", "Points to", "Size", "Dimensions", "Changed", "Created", "Permissions"]);
    expect(rows).toContainEqual(["Size", "1 byte"]);
    expect(rows).toContainEqual(["Dimensions", "4 × 3 pixels"]);
  });
});
