import { useEffect } from "react";
import { useAgentStore } from "../agent/agent-store";
import { ConnectionView } from "../agent/ConnectionView";
import { useConversationStore } from "../agent/conversation-store";
import { useModelMenuStore } from "../agent/model-menu-store";
import { useTreeStore } from "../file-tree/tree-store";

interface AgentTabProps {
  /** Whether the user is in agent mode. */
  active: boolean;
}

/** Connects the agent tab to its stores, and to opencode once it is needed for a folder. */
export function AgentTab({ active }: AgentTabProps) {
  const agent = useAgentStore();
  const menu = useModelMenuStore();
  const root = useTreeStore((state) => state.root);
  const canReset = useConversationStore(({ items }) => items.length > 0);
  const { connect } = agent;

  useEffect(() => {
    if (active && useAgentStore.getState().root !== root) void connect(root);
  }, [active, root, connect]);

  return (
    <ConnectionView
      status={agent.status}
      error={agent.error}
      models={agent.models}
      modelKey={agent.modelKey}
      isMenuOpen={menu.open}
      canReset={canReset}
      onReset={() => useConversationStore.getState().askReset(true)}
      onConnect={() => void connect(root)}
      onOpenMenu={menu.openMenu}
    />
  );
}
