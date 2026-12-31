import { describe, expect, it } from "bun:test";
import { askBeforeChanges, type PermissionRule } from "../src/agent/session-permissions";

const rule = (action: string, effect: PermissionRule["effect"], resource = "*"): PermissionRule => ({ action, resource, effect });

/** What opencode does with the rules: the last one that matches counts. */
const effect = (rules: PermissionRule[], action: string) =>
  rules.findLast((each) => new Bun.Glob(each.action).match(action) && each.resource === "*")?.effect;

describe("permissions of a session", () => {
  it("asks for everything that may change files, also for unknown tools", () => {
    for (const rules of [askBeforeChanges(), askBeforeChanges([rule("*", "allow"), rule("shell", "allow")])]) {
      expect(["edit", "shell", "some_server_tool"].map((action) => effect(rules, action))).toEqual(["ask", "ask", "ask"]);
      expect(["read", "grep", "question", "subagent"].map((action) => effect(rules, action))).toEqual([
        "allow", "allow", "allow", "allow",
      ]);
    }
  });

  it("keeps what was forbidden or asked for before", () => {
    const rules = askBeforeChanges([rule("*", "allow"), rule("read", "ask", "*.env"), rule("shell", "deny"), rule("webfetch", "deny")]);
    expect(rules).toContainEqual(rule("read", "ask", "*.env"));
    expect([effect(rules, "shell"), effect(rules, "webfetch")]).toEqual(["deny", "deny"]);
  });
});
