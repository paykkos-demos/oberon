import { primaryName } from "../shared/primary-modifier";
import { palette } from "../shared/theme";
import { Button } from "./Button";
import { WelcomeScene } from "./WelcomeScene";

const SCENE_WIDTH = 64;
const SCENE_HEIGHT = 24;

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
        <WelcomeScene width={SCENE_WIDTH} height={SCENE_HEIGHT} />
        <Button label="Continue" onActivate={onContinue} focused={true} />
        <text fg={palette.muted} textAlign="center">
          {`press ${primaryName()}+W to quit`}
        </text>
      </box>
    </box>
  );
}
