import { useInputHeightStore } from "../agent/input-height-store";
import { useAgentStore } from "../agent/agent-store";
import { AgenticView } from "../agent/AgenticView";
import { useConversationStore } from "../agent/conversation-store";
import { typedQuestion } from "../agent/open-requests";
import { useFocusStore } from "./focus-store";

/** Connects the output and the input to the conversation. Apart from `CodeTreeView`, so new text only renders these. */
export function AgentArea({ width }: { width: number }) {
  const { inputHeight, setInputHeight } = useInputHeightStore();
  const { focused, setFocus } = useFocusStore();
  const { items, isRunning, submit, stop } = useConversationStore();
  const isConnected = useAgentStore(({ status, modelKey }) => status === "connected" && modelKey !== null);

  return (
    <AgenticView
      width={width}
      inputHeight={inputHeight}
      focused={focused}
      items={items}
      isRunning={isRunning}
      isConnected={isConnected}
      isAsked={typedQuestion(items) !== undefined}
      onSelect={setFocus}
      onInputHeight={setInputHeight}
      onSubmit={submit}
      onStop={stop}
    />
  );
}
