import { afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dataFolder } from "../src/shared/data-folder";
import { addRecentFolder, isSameFolder, MAX_RECENT_FOLDERS, readRecentFolders } from "../src/welcome/recent-folders";
import { folderEntries } from "../src/welcome/folder-entries";

const file = () => path.join(dataFolder(), "recent-folders.json");

describe("recent folders", () => {
  afterEach(() => fs.rmSync(dataFolder(), { recursive: true, force: true }));

  it("are in .oberon in the home folder, which the tests replace", () => {
    expect(dataFolder()).toBe(path.join(os.homedir(), ".oberon"));
    expect(dataFolder().startsWith(fs.realpathSync(os.tmpdir()))).toBe(true);
  });

  it("are kept newest first, once each, up to a limit", () => {
    expect(readRecentFolders()).toEqual([]);
    for (let i = 0; i <= MAX_RECENT_FOLDERS; i++) addRecentFolder(`/folder ${i}`);
    addRecentFolder("/folder 5");
    const folders = readRecentFolders();
    expect(folders).toHaveLength(MAX_RECENT_FOLDERS);
    expect(folders.slice(0, 2)).toEqual(["/folder 5", `/folder ${MAX_RECENT_FOLDERS}`]);
    expect(folders).not.toContain("/folder 0");
    expect(fs.readdirSync(dataFolder())).toEqual(["recent-folders.json"]);
  });

  it("survive a broken file", () => {
    fs.mkdirSync(dataFolder());
    for (const content of ["", "{", "null", "[]", '{"folders": 1}', '{"folders": [1, "relative", null]}']) {
      fs.writeFileSync(file(), content);
      expect(readRecentFolders()).toEqual([]);
    }
    addRecentFolder("/a");
    expect(readRecentFolders()).toEqual(["/a"]);
  });

  it("do no harm if they cannot be saved", () => {
    fs.writeFileSync(dataFolder(), "a file is in the way");
    addRecentFolder("/a");
    expect(readRecentFolders()).toEqual([]);
  });

  it("ignore upper and lower case on Windows only", () => {
    expect(isSameFolder("C:\\Code", "c:\\code", "win32")).toBe(true);
    expect(isSameFolder("/Code", "/code", "linux")).toBe(false);
  });
});

describe("folderEntries", () => {
  it("lists five recent folders, without the current one", () => {
    const recent = ["/home/me/a", "/b", "/c", "/d", "/e", "/f", "/g"];
    expect(folderEntries("/home/me/a", null, recent, "/home/me").map(({ label, folder }) => [label, folder])).toEqual([
      ["Current folder", "/home/me/a"],
      ["Choose folder", null],
      ...["b", "c", "d", "e", "f"].map((name) => [name, `/${name}`]),
    ]);
  });

  it("shows the folder from the dialog", () => {
    expect(folderEntries("/a", "/home/me/b", [], "/home/me")[1]).toMatchObject({ detail: "~/b", folder: "/home/me/b" });
  });

  it("names a folder without a name by its path", () => {
    expect(folderEntries("/a", null, ["/"], "/home/me")[2]).toMatchObject({ label: "/", detail: "/" });
  });
});
