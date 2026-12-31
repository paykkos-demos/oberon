import { useRef } from "react";
import type { BoxRenderable } from "@opentui/core";
import { DIVIDER_SIZE } from "../shared/layout";
import { PanelDivider } from "../shared/PanelDivider";
import { AgentPanel } from "./AgentPanel";
import { fitInputHeight, MIN_INPUT_HEIGHT, MIN_OUTPUT_HEIGHT } from "./input-height-store";
import { isWaitingForUser } from "./open-requests";
import { Output } from "./Output";
import type { OutputItem } from "./output-items";
import { PromptInput } from "./PromptInput";

export type AgentPanelId = "agent-output" | "agent-input";

export interface AgenticViewProps {
  width: number;
  inputHeight: number;
  /** The id of the focused panel, also if it is not one of these. */
  focused: string;
  items: OutputItem[];
  isRunning: boolean;
  isFinished: boolean;
  /** Whether this is on screen, and not the code editor. */
  isShown: boolean;
  isConnected: boolean;
  /** Whether typed text answers a question of the agent. */
  isAsked: boolean;
  onSelect: (panel: AgentPanelId) => void;
  onInputHeight: (height: number) => void;
  onSubmit: (text: string) => boolean;
  onStop: () => void;
}

const isInProgress = (item: OutputItem | undefined) =>
  item?.kind === "text" || item?.kind === "thoughts"
    ? !item.isDone
    : item?.kind === "tool"
      ? item.status === "running"
      : item !== undefined && isWaitingForUser(item);

/** Replaces the code editor in agent mode: the output of the agent, and the input below it. */
export function AgenticView(props: AgenticViewProps) {
  const { width, inputHeight, focused, items, isRunning, onSelect, onInputHeight } = props;
  const viewRef = useRef<BoxRenderable | null>(null);
  const isInputFocused = focused === "agent-input";
  const isOutputFocused = focused === "agent-output";
  const selectInput = () => onSelect("agent-input");
  const selectOutput = () => onSelect("agent-output");

  const dragTo = (y: number) => {
    const view = viewRef.current;
    if (view) onInputHeight(fitInputHeight(view.screenY + view.height - y - DIVIDER_SIZE, view.height));
  };

  return (
    <box ref={viewRef} flexDirection="column" width={width} flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
      <AgentPanel label="output" focused={isOutputFocused} minHeight={MIN_OUTPUT_HEIGHT} onSelect={selectOutput}>
        <Output
          items={items}
          isWaiting={isRunning && !isInProgress(items.at(-1))}
          isFinished={props.isFinished}
          isShown={props.isShown}
          focused={isOutputFocused}
          onSelect={selectOutput}
        />
      </AgentPanel>
      <PanelDivider orientation="horizontal" onDrag={dragTo} />
      <AgentPanel
        label="input"
        focused={isInputFocused}
        height={inputHeight}
        minHeight={MIN_INPUT_HEIGHT}
        onSelect={selectInput}
      >
        <PromptInput
          focused={isInputFocused}
          isConnected={props.isConnected}
          isRunning={isRunning}
          isWorking={isRunning && !items.some(isWaitingForUser)}
          isAsked={props.isAsked}
          onSubmit={props.onSubmit}
          onStop={props.onStop}
          onSelect={selectInput}
        />
      </AgentPanel>
    </box>
  );
}
