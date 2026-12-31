import { useTerminalDimensions } from "@opentui/react";
import { useAppArea } from "../shared/app-area";
import { Button } from "../shared/Button";
import { palette } from "../shared/theme";
import type { FolderEntry } from "./folder-entries";
import { FolderRow } from "./FolderRow";
import { FIXED_ENTRIES, type WelcomeLayout } from "./welcome-layout";
import { WelcomeScene } from "./WelcomeScene";

export interface WelcomeViewProps {
  layout: WelcomeLayout;
  entries: FolderEntry[];
  /** The entry the keyboard is at, or null before the first choice. */
  activeId: string | null;
  /** A line below the current folder. */
  note: string;
  canContinue: boolean;
  onActivate: (entry: FolderEntry) => void;
  onContinue: () => void;
}

/** The scene in the whole window, and a panel that asks which folder to open. */
export function WelcomeView(props: WelcomeViewProps) {
  const { layout, entries, activeId, note, canContinue, onActivate, onContinue } = props;
  const { margin } = useAppArea();
  const terminal = useTerminalDimensions();
  const { isFramed } = layout;

  const row = (entry: FolderEntry) => (
    <FolderRow key={entry.id} entry={entry} active={entry.id === activeId} onActivate={() => onActivate(entry)} />
  );
  const [current, choose] = entries;
  const recent = entries.slice(FIXED_ENTRIES);

  return (
    <box width="100%" height="100%" alignItems="center" justifyContent="center">
      {/* The scene is the only thing that also covers the margin around the app. */}
      <box position="absolute" left={-margin} top={-margin} width={terminal.width} height={terminal.height}>
        <WelcomeScene width={terminal.width} height={terminal.height} />
      </box>
      <box
        border={isFramed}
        borderStyle="rounded"
        borderColor={palette.accent}
        title=" oberon "
        titleColor={palette.accent}
        titleAlignment="center"
        // OpenTUI leaves the scene out below a box, but only if the box has a solid color.
        backgroundColor={palette.background}
        flexDirection="column"
        flexShrink={0}
        width={layout.width}
        paddingX={isFramed ? 1 : 0}
        paddingY={layout.isPadded ? 1 : 0}
      >
        {row(current)}
        {layout.isNoteShown && (
          <text fg={palette.gitModified} wrapMode="none" height={1} flexShrink={0} marginLeft={1} selectable={false}>
            {note}
          </text>
        )}
        {row(choose)}
        {recent.length > 0 && (
          <text fg={palette.muted} height={1} flexShrink={0} marginTop={1} marginLeft={1} selectable={false}>
            recent folders
          </text>
        )}
        {recent.map(row)}
        <box flexDirection="row" flexShrink={0} justifyContent="center" marginTop={isFramed ? 1 : 0}>
          <Button
            label="Continue"
            onActivate={onContinue}
            focused={canContinue}
            disabled={!canContinue}
            surface={palette.background}
          />
        </box>
      </box>
    </box>
  );
}
