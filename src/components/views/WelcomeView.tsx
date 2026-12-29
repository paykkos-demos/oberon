import { Button } from "../ui-elements/Button";
import { FramePlayer } from "../ui-elements/FramePlayer";
import { palette } from "../../theme";

const VIDEO_WIDTH = 64;
const VIDEO_HEIGHT = 24;

export interface WelcomeViewProps {
  onContinue: () => void;
}

export function WelcomeView({ onContinue }: WelcomeViewProps) {
  return (
    <box
      width="100%"
      height="100%"
      alignItems="center"
      justifyContent="center"
      backgroundColor={palette.background}
    >
      <box
        border
        borderStyle="rounded"
        borderColor={palette.accent}
        title=" oberon "
        titleColor={palette.accent}
        titleAlignment="center"
        flexDirection="column"
        alignItems="center"
        gap={1}
        paddingX={3}
        paddingY={1}
      >
        <FramePlayer width={VIDEO_WIDTH} height={VIDEO_HEIGHT} />
        <Button label="Continue" onActivate={onContinue} focused={true} />
        <text fg={palette.muted} textAlign="center">
          press Ctrl+Q to quit
        </text>
      </box>
    </box>
  );
}
