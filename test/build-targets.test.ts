import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { targets } from "../scripts/targets";

const lockfile = readFileSync(join(import.meta.dir, "../bun.lock"), "utf8");

describe("Build targets", () => {
  it.each(targets)("has native packages for $name", (target) => {
    expect(lockfile).toContain(`"@opentui/core-${target.opentui}": [`);
    expect(lockfile).toContain(`"@typescript/typescript-${target.typescript}": [`);
    expect(lockfile).toContain(`"@resvg/resvg-js-${target.resvg}": [`);
  });
});

describe("Parts left out of the apps", () => {
  it("are not used by the source", () => {
    const removed =
      /Bun\.(build|Image|redis|RedisClient|serve|\$|sql|SQL)|WebAssembly|Temporal|bun:(sqlite|test)|node:(sqlite|inspector|test|wasi)|<(code|markdown|diff)[\s>]/;
    const source = join(import.meta.dir, "../src");
    for (const file of new Bun.Glob("**/*.{ts,tsx}").scanSync(source)) {
      expect(removed.exec(readFileSync(join(source, file), "utf8"))?.[0], file).toBeUndefined();
    }
  });
});
