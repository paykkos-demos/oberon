import { Button } from "../shared/Button";
import { palette } from "../shared/theme";
import { Tooltip } from "../shared/Tooltip";
import { useTooltip } from "../shared/use-tooltip";

const TOOLTIP = "Commit what is in Staged";
const TOOLTIP_HEIGHT = 3;
const TOOLTIP_WIDTH = TOOLTIP.length + 4;
const BUTTON_WIDTH = 14;

/** Below the list of changed files. */
export function CommitButton({ surface = palette.panel, onPress }: { surface?: string; onPress: () => void }) {
  const tooltip = useTooltip();
  return (
    <box flexDirection="row" flexShrink={0} justifyContent="center">
      <box width={BUTTON_WIDTH} flexShrink={0} onMouseOver={tooltip.wait} onMouseOut={tooltip.hide} onMouseDown={tooltip.hide}>
        <Button label="Commit" surface={surface} onActivate={onPress} />
        {tooltip.visible && <Tooltip text={TOOLTIP} top={-TOOLTIP_HEIGHT} left={Math.floor((BUTTON_WIDTH - TOOLTIP_WIDTH) / 2)} />}
      </box>
    </box>
  );
}
