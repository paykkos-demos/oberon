import { Button } from "../shared/Button";
import { palette } from "../shared/theme";
import type { AgentConnection } from "./agent-store";
import { ModelField } from "./ModelField";
import type { ModelMenuAnchor } from "./model-menu-store";

const INFO = "Agent mode uses opencode. It has to be installed and configured separately.";
const NO_MODELS = "opencode has no models. Set up a provider in opencode, then try again.";

export interface ConnectionViewProps extends Pick<AgentConnection, "status" | "error" | "models" | "modelKey"> {
  isMenuOpen: boolean;
  /** Whether there is a conversation that can be reset. */
  canReset: boolean;
  onReset: () => void;
  onConnect: () => void;
  onOpenMenu: (anchor: ModelMenuAnchor) => void;
}

/** The content of the agent tab: the connection to opencode, and the choice of the model. */
export function ConnectionView(props: ConnectionViewProps) {
  const { status, error, models, modelKey, isMenuOpen, canReset, onReset, onConnect, onOpenMenu } = props;
  const model = models.find(({ key }) => key === modelKey);
  const problem = error ?? (status === "connected" && !model ? NO_MODELS : null);

  return (
    <box flexDirection="column" flexGrow={1} minHeight={0} paddingX={1} gap={1} overflow="hidden">
      {status === "disconnected" && (
        <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
          {INFO}
        </text>
      )}
      {status === "connected" && (
        <text fg={palette.gitAdded} wrapMode="word" flexShrink={0} selectable={false}>
          Connected to opencode
        </text>
      )}
      {status === "connecting" && (
        <text fg={palette.muted} wrapMode="word" flexShrink={0} selectable={false}>
          Connecting…
        </text>
      )}
      {model && <ModelField value={model.name} open={isMenuOpen} onOpen={onOpenMenu} />}
      {model && (
        <box flexDirection="row" flexShrink={0} justifyContent="center">
          <Button label="Reset session" disabled={!canReset} onActivate={onReset} />
        </box>
      )}
      {(status === "disconnected" || problem !== null) && (
        <box flexDirection="row" flexShrink={0} justifyContent="center">
          <Button label="Try to connect" onActivate={onConnect} />
        </box>
      )}
      {problem !== null && (
        <text fg={palette.gitDeleted} wrapMode="word" flexShrink={0} selectable={false}>
          {problem}
        </text>
      )}
    </box>
  );
}
