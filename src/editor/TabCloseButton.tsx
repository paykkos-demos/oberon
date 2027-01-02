import { useState } from "react";
import { ButtonIcon } from "../icons/ButtonIcon";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { Tooltip } from "../shared/Tooltip";
import { useTooltip } from "../shared/use-tooltip";

interface TabCloseButtonProps {
  isUnsaved: boolean;
  color: string;
  /** That of the tab. */
  background: string;
  onClose: () => void;
}

/** The × of a tab. As in VS Code, a dot takes its place while there are unsaved changes, until the pointer is on it. */
export function TabCloseButton({ isUnsaved, color, background, onClose }: TabCloseButtonProps) {
  const [hovered, setHovered] = useState(false);
  const tooltip = useTooltip();
  const surface = hovered ? palette.surfaceHover : background;

  return (
    <box
      ref={handPointer}
      height={1}
      flexShrink={0}
      backgroundColor={surface}
      onMouseOver={() => {
        setHovered(true);
        tooltip.wait();
      }}
      onMouseOut={() => {
        setHovered(false);
        tooltip.hide();
      }}
      onMouseDown={tooltip.hide}
      onMouseUp={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <ButtonIcon name={isUnsaved && !hovered ? "unsaved" : "close"} color={color} background={surface} isHot={hovered} />
      {tooltip.visible && <Tooltip text="Close" top={1} right={0} />}
    </box>
  );
}
