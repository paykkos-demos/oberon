import { IconButton } from "../shared/IconButton";
import { Modal } from "../shared/Modal";
import { palette } from "../shared/theme";
import { BranchList } from "./BranchList";
import { useBranchPickerStore } from "./branch-picker-store";
import { BRANCH_LEGEND, branchDetails } from "./branch-text";
import type { Branch } from "./read-branches";
import { SwitchReason } from "./SwitchReason";

const MAX_WIDTH = 104;
/** The height of both lists with their frames, however many branches there are. Only a low window makes them shorter. */
const LIST_HEIGHT = 14;
const MIN_LIST_HEIGHT = 5;

interface BranchPickerProps {
  /** The open folder, which the paths of files start at. */
  root: string;
  /** Whether another modal is above it. */
  isCovered: boolean;
  onSelect: (ref: string) => void;
  onDelete: (branch: Branch) => void;
  onFetch: () => void;
  onSwitch: () => void;
  onClose: () => void;
}

/** Shows the local and the remote branches, and switches to the selected one. */
export function BranchPicker({ root, isCovered, onSelect, onDelete, onFetch, onSwitch, onClose }: BranchPickerProps) {
  const { branches, error, selected, problem, checked, work, isFetched } = useBranchPickerStore();
  const chosen = branches?.find(({ ref }) => ref === selected);
  const [name, details] = chosen ? branchDetails(chosen) : ["No branch selected", ""];
  const emptyText = branches === null ? "reading…" : "no branches";
  const local = branches?.filter(({ isRemote }) => !isRemote) ?? [];
  const remote = branches?.filter(({ isRemote }) => isRemote) ?? [];
  const canSwitch = chosen !== undefined && checked === selected && problem === null && work === null;
  const isSwitching = work === "switching";
  const list = { emptyText, selected, onSelect, onDelete };
  const note = work === "fetching" ? "Fetching…" : isFetched ? "Fetched" : "";

  return (
    <Modal
      label="branches"
      maxWidth={MAX_WIDTH}
      isCovered={isCovered}
      startsAtTop
      buttons={[
        { label: isSwitching ? "Switching…" : "Switch", disabled: !canSwitch, onActivate: onSwitch },
        { label: "Abort", disabled: isSwitching, onActivate: onClose },
      ]}
    >
      {/* The tooltips of the lists reach over the details. */}
      <box flexDirection="column" flexShrink={1} minHeight={0} zIndex={1}>
        {/* The tooltip of the button reaches over the lists. */}
        <box flexDirection="row" flexShrink={0} height={1} gap={1} zIndex={2}>
          <text fg={palette.muted} flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} wrapMode="none" truncate selectable={false}>
            {BRANCH_LEGEND}
          </text>
          <text fg={palette.textDim} flexShrink={0} wrapMode="none" selectable={false}>
            {note}
          </text>
          <IconButton icon="↻" label="Fetch from the remotes" hasTooltipToLeft active={false} onPress={onFetch} />
        </box>
        {/* Not as the `height`, which OpenTUI would not shrink. */}
        <box flexDirection="row" zIndex={1} flexBasis={LIST_HEIGHT} flexShrink={1} minHeight={MIN_LIST_HEIGHT} gap={1}>
          <BranchList label={`local (${local.length})`} branches={local} {...list} />
          <BranchList label={`remote (${remote.length})`} branches={remote} {...list} />
        </box>
      </box>
      {error !== null ? (
        <text fg={palette.gitDeleted} wrapMode="word" flexShrink={0} selectable={false}>
          {error}
        </text>
      ) : (
        <box flexDirection="column" flexShrink={0}>
          <text fg={chosen ? palette.text : palette.muted} height={1} wrapMode="none" truncate selectable={false}>
            {name}
          </text>
          <text fg={palette.textDim} height={1} wrapMode="none" truncate selectable={false}>
            {details}
          </text>
        </box>
      )}
      <SwitchReason problem={problem} root={root} />
    </Modal>
  );
}
