import { useState } from "react";
import { welcomeVideo } from "../shared/asset-paths";
import { fileOnDisk } from "../shared/file-on-disk";
import { palette } from "../shared/theme";
import { Button } from "./Button";

const VIDEO_WIDTH = 64;
const VIDEO_HEIGHT = 24;

export interface WelcomeViewProps {
  onContinue: () => void;
}

export function WelcomeView({ onContinue }: WelcomeViewProps) {
  const [video] = useState(() => fileOnDisk(welcomeVideo));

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
        <video source={video} width={VIDEO_WIDTH} height={VIDEO_HEIGHT} fit="fill" audio={false} autoplay loop />
        <Button label="Continue" onActivate={onContinue} focused={true} />
        <text fg={palette.muted} textAlign="center">
          press Ctrl+Q to quit
        </text>
      </box>
    </box>
  );
}
