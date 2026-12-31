import { useAppArea } from "./app-area";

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
      onMouseUp={onClick}
    />
  );
}
