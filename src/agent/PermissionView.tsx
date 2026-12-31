import { palette } from "../shared/theme";
import type { PermissionItem } from "./output-items";

const MAX_PATCH_LINES = 20;
/** The lines that name the file, which is shown anyway. */
const PATCH_HEADER = /^(Index: |=+$|--- |\+\+\+ |\\ No newline)/;

const DECISIONS = { once: "Allowed.", always: "Always allowed.", reject: "Denied.", closed: "No longer needed." };

const lineColor = (line: string) =>
  line.startsWith("+") ? palette.gitAdded : line.startsWith("-") ? palette.gitDeleted : palette.muted;

/** What the agent asked to do, and the decision from the modal. */
export function PermissionView({ item }: { item: PermissionItem }) {
  const { action, resources, patch, decision } = item;
  const lines = patch.split("\n").filter((line) => line !== "" && !PATCH_HEADER.test(line));
  const hiddenLines = lines.length - MAX_PATCH_LINES;

  return (
    <box flexDirection="column" flexShrink={0}>
      <text fg={palette.highlight} wrapMode="word" flexShrink={0}>{`Allow ${action}?`}</text>
      <text fg={palette.text} wrapMode="word" flexShrink={0}>
        {resources.join("\n")}
      </text>
      {lines.slice(0, MAX_PATCH_LINES).map((line, index) => (
        <text key={index} fg={lineColor(line)} wrapMode="word" flexShrink={0}>
          {line}
        </text>
      ))}
      {hiddenLines > 0 && <text fg={palette.muted} flexShrink={0}>{`… and ${hiddenLines} more lines`}</text>}
      <text fg={palette.muted} flexShrink={0}>
        {decision === null ? "Waiting for your decision…" : DECISIONS[decision]}
      </text>
    </box>
  );
}
