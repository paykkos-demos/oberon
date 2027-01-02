import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { PathList } from "../shared/PathList";
import { listedPath } from "../shared/short-path";
import { palette } from "../shared/theme";
import type { SwitchProblem } from "./switch-problem";

/** Two lines for the text and one for its files, so that the buttons stay where they are. */
const HEIGHT = 3;
const MAX_NAMES = 3;
/** `PathList` adds one for its horizontal scrollbar, which the files have while it is not needed. So there are five at most. */
const MAX_ROWS = 4;

/** The files of a problem: some names in one row, or all of them in a list after a click. */
function Files({ rows, open, onToggle }: { rows: readonly string[]; open: boolean; onToggle: () => void }) {
  const [hovered, setHovered] = useState(false);
  const more = rows.length - MAX_NAMES;
  const names = rows.slice(0, MAX_NAMES).join(", ") + (more > 0 ? ` and ${more} more` : "");
  const title = open ? `▾ ${rows.length === 1 ? "1 file" : `${rows.length} files`}` : `▸ ${names}`;

  return (
    <>
      <box
        ref={handPointer}
        height={1}
        maxWidth="100%"
        flexShrink={0}
        alignSelf="flex-start"
        backgroundColor={hovered ? palette.surfaceHover : undefined}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        onMouseDown={(event) => {
          if (event.button === 0) onToggle();
        }}
      >
        <text fg={hovered ? palette.text : palette.textDim} wrapMode="none" truncate selectable={false}>
          {title}
        </text>
      </box>
      {open && (
        <box flexDirection="column" flexShrink={1} minHeight={0} paddingLeft={2}>
          <PathList rows={rows} width={Math.max(...rows.map((row) => Bun.stringWidth(row)))} maxRows={MAX_ROWS} />
        </box>
      )}
    </>
  );
}

/** Why a switch is not possible. Keeps its space while there is no problem. */
export function SwitchReason({ problem, root }: { problem: SwitchProblem | null; root: string }) {
  const [wantsOpen, setWantsOpen] = useState(false);
  const rows = problem?.paths?.map((file) => listedPath(file, root));
  const isOpen = wantsOpen && rows !== undefined;

  return (
    // The key, because OpenTUI does not let a box shrink again that once had a height.
    <box key={String(isOpen)} flexDirection="column" {...(isOpen ? { flexShrink: 1, minHeight: HEIGHT } : { flexShrink: 0, height: HEIGHT })}>
      {problem && (
        <text fg={palette.gitModified} wrapMode="word" flexShrink={isOpen ? 0 : 1} minHeight={0} selectable={false}>
          {problem.text}
        </text>
      )}
      {rows && <Files rows={rows} open={isOpen} onToggle={() => setWantsOpen(!isOpen)} />}
    </box>
  );
}
