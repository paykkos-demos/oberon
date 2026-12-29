import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { targets } from "../scripts/targets";

const lockfile = readFileSync(join(import.meta.dir, "../bun.lock"), "utf8");

describe("Build targets", () => {
  it.each(targets)("has native packages for $name", (target) => {
    expect(lockfile).toContain(`"@opentui/core-${target.opentui}": [`);
    expect(lockfile).toContain(`"@resvg/resvg-js-${target.resvg}": [`);
  });
});
