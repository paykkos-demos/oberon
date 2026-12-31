import type { MouseEvent } from "@opentui/core";
import { useAppArea } from "./app-area";

/** For the mouse presses on menus: OpenTUI would clear the text selection, which an entry may need. */
export const keepSelection = (event: MouseEvent) => event.preventDefault();

/** An invisible layer over the app and its margin, right below a menu. It takes the clicks beside the menu. */
export function Backdrop({ onClick }: { onClick: () => void }) {
  const { margin, width, height } = useAppArea();
  return (
    <box
      position="absolute"
      top={-margin}
      left={-margin}
      width={width + 2 * margin}
      height={height + 2 * margin}
      zIndex={999}
      onMouseDown={keepSelection}
      onMouseUp={onClick}
    />
  );
}
