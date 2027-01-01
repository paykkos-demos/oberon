import type { Fold } from "../highlighting/find-folds";
import type { Definition, TextPosition } from "../language/find-definition";
import type { NameInfo } from "../language/find-info";
import type { FindSuggestions } from "../language/suggestion";
import type { Reveal, ScrollOffset } from "./editor-store";
import type { EditorTab } from "./editor-tab";
import type { PictureSettings } from "../pictures/picture-files";
import type { ChangeKind } from "../version-control/parse-status";
import type { CaretPosition, EditCarets, HistoryStep, RestoredText } from "../shared/undo-history";

/** The id of the text element. */
export const EDITOR_TEXT_ID = "editor-text";

export interface CodeEditorPanelProps {
  width: number;
  focused: boolean;
  tabs: EditorTab[];
  activePath: string | null;
  peekPath: string | null;
  /** What git says about the file of a tab. */
  changeOf: (tab: EditorTab) => ChangeKind | undefined;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  folds: Record<string, readonly Fold[]>;
  onActivate: (path: string) => void;
  onKeep: (path: string) => void;
  onClose: (path: string) => void;
  onContent: (content: string, carets: EditCarets) => void;
  onHistoryStep: (step: HistoryStep) => void;
  restored: RestoredText | null;
  onRestored: () => void;
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  onCaret: (path: string, caret: CaretPosition) => void;
  onFolds: (path: string, folds: readonly Fold[]) => void;
  onPicture: (path: string, settings: Partial<PictureSettings>) => void;
  onOpenLink: (url: string) => void;
  reveal: Reveal | null;
  onRevealed: () => void;
  findDefinition: (path: string, position: TextPosition) => Promise<Definition | null>;
  findSuggestions: FindSuggestions;
  /** The type and the description of a name, which are shown when the pointer rests on it. */
  findInfo: (path: string, position: TextPosition) => Promise<NameInfo | null>;
  /** Whether a menu or a modal is open, which the suggestions and the info must not stay behind. */
  isCovered: boolean;
  onOpenDefinition: (path: string, position: TextPosition) => void;
  onSelect: () => void;
}
