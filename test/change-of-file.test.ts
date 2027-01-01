import { afterAll, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { changeFinder } from "../src/version-control/change-of-file";
import { parseStatus } from "../src/version-control/parse-status";
import { createTempProject } from "./utils/temp-project";

describe("changeFinder", () => {
  const project = createTempProject();
  const at = (...names: string[]) => path.join(project, ...names);
  afterAll(() => fs.rmSync(project, { recursive: true }));

  const hash = "0".repeat(40);
  const status = parseStatus(
    [
      `1 AM N... 100644 100644 100644 ${hash} ${hash} b.ts`,
      `1 M. N... 100644 100644 100644 ${hash} ${hash} alpha/one.ts`,
      "? alpha/inner/caf\u00e9.ts",
      "",
    ].join("\0"),
  );

  it("finds files by their full path, and prefers the change that is not staged", () => {
    const changeOf = changeFinder(project, status);
    expect(changeOf(at("b.ts"))).toBe("modified");
    expect(changeOf(at("alpha/one.ts"))).toBe("modified");
    expect(changeOf(at("one.ts"))).toBeUndefined();
    expect(changeOf(path.dirname(project))).toBeUndefined();
  });

  it("gives a folder the most important change in it, but not a deleted file", () => {
    const changes = (records: [string, string][]) => parseStatus(records.map(([xy, file]) => (xy === "?" ? `? ${file}` : `1 ${xy} N... 100644 100644 100644 ${hash} ${hash} ${file}`)).join("\0"));
    const changeOf = changeFinder(project, changes([["?", "alpha/inner/new.ts"], [".M", "alpha/one.ts"], [".D", "Zeta/z.txt"]]));
    const kinds = [at(), at("alpha"), at("alpha/inner"), at("Zeta")].map((folder) => changeOf(folder, true));
    expect(kinds).toEqual(["modified", "modified", "untracked", undefined]);
    expect(changeOf(at("alpha"))).toBeUndefined();
    expect(changeFinder(at("alpha"), changes([[".M", "b.ts"]]))(at("alpha"), true)).toBeUndefined();
  });

  it("works in a folder of a larger repository, also for files outside of it", () => {
    const changeOf = changeFinder(at("alpha"), status);
    expect(changeOf(at("alpha/one.ts"))).toBe("modified");
    expect(changeOf(at("b.ts"))).toBe("modified");
    expect(changeOf(at("alpha/inner/cafe\u0301.ts"))).toBe("untracked");
  });
});
