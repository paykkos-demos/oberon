import { useEffect, useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { PathList } from "../shared/PathList";
import { inOneLine } from "../shared/short-path";
import { palette } from "../shared/theme";
import { readContributors, type Contributor, type Contributors } from "../version-control/read-contributors";

interface ContributorsSectionProps {
  path: string;
  isDirectory: boolean;
  open: boolean;
  onToggle: () => void;
}

const MAX_ROWS = 6;
const GAP = "  ";

/** One line for each person, in columns. */
export function contributorRows(people: readonly Contributor[]): string[] {
  const cells = people.map(({ name, commits, lastCommit }) => ({
    name: inOneLine(name),
    commits: `${commits.toLocaleString("en")} ${commits === 1 ? "commit " : "commits"}`,
    last: `last ${lastCommit.toLocaleDateString("en-GB", { dateStyle: "medium" })}`,
  }));
  const nameWidth = Math.max(...cells.map(({ name }) => Bun.stringWidth(name)));
  const commitsWidth = Math.max(...cells.map(({ commits }) => commits.length));
  return cells.map(({ name, commits, last }) =>
    [name + " ".repeat(nameWidth - Bun.stringWidth(name)), commits.padStart(commitsWidth), last].join(GAP),
  );
}

/** Only mounted while the section is open, so git does not run before that. */
function ContributorList({ path, isDirectory }: { path: string; isDirectory: boolean }) {
  const [result, setResult] = useState<Contributors | null>(null);

  useEffect(() => {
    const reading = new AbortController();
    void readContributors(path, isDirectory, reading.signal).then((read) => {
      if (!reading.signal.aborted) setResult(read);
    });
    return () => reading.abort();
  }, [path, isDirectory]);

  if (result && "people" in result) {
    const rows = contributorRows(result.people);
    return <PathList rows={rows} width={Math.max(...rows.map((row) => Bun.stringWidth(row)))} maxRows={MAX_ROWS} />;
  }
  return (
    <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
      {result ? result.problem : "Reading the history…"}
    </text>
  );
}

/** Who committed to an item, hidden until the title is pressed. */
export function ContributorsSection({ open, onToggle, ...item }: ContributorsSectionProps) {
  const [hovered, setHovered] = useState(false);

  return (
    // In a low window, the list gives way before the details do.
    <box flexDirection="column" flexShrink={100} minHeight={open ? 3 : 1}>
      <box
        ref={handPointer}
        height={1}
        flexShrink={0}
        alignSelf="flex-start"
        backgroundColor={hovered ? palette.surfaceHover : undefined}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        onMouseDown={(event) => {
          if (event.button === 0) onToggle();
        }}
      >
        <text fg={palette.text} selectable={false}>
          {`${open ? "▾" : "▸"} Contributors`}
        </text>
      </box>
      {open && (
        <box flexDirection="column" flexShrink={1} minHeight={0} paddingLeft={2}>
          <ContributorList {...item} />
        </box>
      )}
    </box>
  );
}
