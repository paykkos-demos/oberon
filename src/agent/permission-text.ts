import type { PermissionItem } from "./output-items";

const MAX_LENGTH = 300;

const ACTIONS: Partial<Record<string, string>> = {
  edit: "The agent wants to change files:",
  shell: "The agent wants to run a command:",
  read: "The agent wants to read:",
};

/** The question of a permission, short enough for a modal. The output has all of it. */
export function permissionText({ action, resources }: PermissionItem): string {
  const details = resources.join("\n");
  const shown = details.length > MAX_LENGTH ? `${details.slice(0, MAX_LENGTH)}…` : details;
  return `${ACTIONS[action] ?? `The agent wants to use “${action}”:`}\n\n${shown}`;
}
