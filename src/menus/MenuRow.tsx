import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { menuHint, type MenuEntry } from "./menu-width";

interface MenuRowProps {
  item: MenuEntry;
  highlighted: boolean;
  onHighlight: () => void;
  onActivate: () => void;
}

export function MenuRow({ item, highlighted, onHighlight, onActivate }: MenuRowProps) {
  const hint = menuHint(item);
  return (
    <box
      ref={handPointer}
      flexDirection="row"
      flexShrink={0}
      justifyContent="space-between"
      backgroundColor={highlighted ? palette.surfaceHover : palette.panel}
      onMouseOver={onHighlight}
      onMouseUp={onActivate}
    >
      <text fg={highlighted ? palette.text : palette.textDim} selectable={false}>
        {item.label}
      </text>
      {hint && (
        <text fg={highlighted ? palette.accent : palette.muted} selectable={false}>
          {hint}
        </text>
      )}
    </box>
  );
}
