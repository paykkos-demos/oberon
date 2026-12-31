export interface PermissionRule {
  action: string;
  resource: string;
  effect: "allow" | "ask" | "deny";
}

/** What the agent may do without asking, because it changes no files. */
const HARMLESS = [
  "read", "glob", "grep", "list", "webfetch", "websearch", "question", "skill", "subagent", "todoread", "todowrite",
  "external_directory",
];

const ALLOW_ALL: PermissionRule = { action: "*", resource: "*", effect: "allow" };

/**
 * The rules of an agent, but it has to ask for everything that may change files. That includes shell commands and
 * tools that Oberon does not know. What it was not allowed before stays forbidden. The last matching rule counts.
 */
export function askBeforeChanges(rules: readonly PermissionRule[] = [ALLOW_ALL]): PermissionRule[] {
  return rules.flatMap((rule): PermissionRule[] => {
    if (rule.effect !== "allow" || HARMLESS.includes(rule.action)) return [rule];
    if (/^[\w-]+$/.test(rule.action)) return [{ ...rule, effect: "ask" }];
    const allowed = HARMLESS.filter((action) => new Bun.Glob(rule.action).match(action));
    return [{ ...rule, effect: "ask" }, ...allowed.map((action) => ({ ...rule, action }))];
  });
}
