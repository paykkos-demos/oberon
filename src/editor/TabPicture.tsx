import { PictureBar, TextSwitch } from "../pictures/PictureBar";
import { DEFAULT_PICTURE, isSvgFile, showsPicture } from "../pictures/picture-files";
import { PictureView } from "../pictures/PictureView";
import type { CodeEditorPanelProps } from "./editor-panel-props";
import type { EditorTab } from "./editor-tab";

interface TabPictureProps extends Pick<CodeEditorPanelProps, "focused" | "onPicture" | "onSelect"> {
  tab: EditorTab;
}

/** The picture of a tab. Above the text of an SVG, only the button that brings the picture back. */
export function TabPicture({ tab, focused, onPicture, onSelect }: TabPictureProps) {
  const isSvg = !tab.changes && isSvgFile(tab.path);
  if (showsPicture(tab)) {
    return (
      <PictureView
        key={tab.id ?? tab.path}
        path={tab.path}
        svg={isSvg ? tab.content : null}
        settings={tab.picture ?? DEFAULT_PICTURE}
        focused={focused}
        onSettings={(settings) => onPicture(tab.path, settings)}
        onSelect={onSelect}
      />
    );
  }
  if (!isSvg) return null;
  return (
    <PictureBar>
      <TextSwitch showsText onToggle={() => onPicture(tab.path, { showsText: false })} />
    </PictureBar>
  );
}
