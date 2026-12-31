import { useTerminalDimensions } from "@opentui/react";
import { palette } from "../shared/theme";
import { Button } from "../shared/Button";
import { PANEL_GAP, PANEL_PADDING_X, PANEL_PADDING_Y, welcomeLayout } from "./welcome-layout";
import { WelcomeScene } from "./WelcomeScene";

export interface WelcomeViewProps {
  onContinue: () => void;
}

export function WelcomeView({ onContinue }: WelcomeViewProps) {
  const terminal = useTerminalDimensions();
  const { scene, isFramed } = welcomeLayout(terminal.width, terminal.height);

  return (
    <box
      width="100%"
      height="100%"
      alignItems="center"
      justifyContent="center"
      backgroundColor={palette.background}
    >
      <box
        border={isFramed}
        borderStyle="rounded"
        borderColor={palette.accent}
        title=" oberon "
        titleColor={palette.accent}
        titleAlignment="center"
        flexDirection="column"
        flexShrink={0}
        alignItems="center"
        gap={PANEL_GAP}
        paddingX={isFramed ? PANEL_PADDING_X : 0}
        paddingY={isFramed ? PANEL_PADDING_Y : 0}
      >
        {scene && <WelcomeScene width={scene.width} height={scene.height} />}
        <Button label="Continue" onActivate={onContinue} focused={true} />
      </box>
    </box>
  );
}
