import type { ReactNode } from "react";
import { palette } from "../shared/theme";

interface AgentPanelProps {
  label: string;
  focused: boolean;
  /** The rows of the panel with its frame. Without it, the panel takes the space that is left. */
  height?: number;
  minHeight: number;
  onSelect: () => void;
  children: ReactNode;
}

/** The frame of the output and the input. */
export function AgentPanel({ label, focused, height, minHeight, onSelect, children }: AgentPanelProps) {
  return (
    <box
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title={` ${label} `}
      titleColor={focused ? palette.text : palette.textDim}
      titleAlignment="center"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexDirection="column"
      height={height}
      flexGrow={height === undefined ? 1 : 0}
      flexShrink={1}
      minHeight={minHeight}
      onMouseDown={onSelect}
      onMouseUp={onSelect}
      onMouseScroll={onSelect}
    >
      {children}
    </box>
  );
}
