import { Modal } from "../shared/Modal";
import { palette } from "../shared/theme";
import { ContributorsSection } from "./ContributorsSection";
import { DetailRow } from "./DetailRow";
import { infoDetails } from "./info-details";
import { useInfoStore } from "./info-store";
import { InfoHeader } from "./InfoHeader";
import { usePictureSize } from "./use-picture-size";

const LABEL_WIDTH = 13;

/** Shows the details of a file or folder. */
export function InfoModal({ target }: { target: string }) {
  const { info, error, content, isComplete, showsContributors, toggleContributors, close } = useInfoStore();
  const picture = usePictureSize(target);
  const isDirectory = content !== null;

  return (
    // The picture in the header has an empty row above and below its icon.
    <Modal label={isDirectory ? "folder info" : "file info"} startsAtTop buttons={[{ label: "Close", isDefault: true, isCancel: true, onActivate: close }]}>
      <box flexDirection="column" flexShrink={1} minHeight={0} overflow="hidden">
        <InfoHeader file={target} isDirectory={isDirectory} type={info?.type ?? "Unknown"} />
        {info &&
          infoDetails({ path: target, info, content, isComplete, picture }).map(([label, text]) => (
            <DetailRow key={label} label={label} text={text} labelWidth={LABEL_WIDTH} />
          ))}
      </box>
      {info && (
        <ContributorsSection path={target} isDirectory={isDirectory} open={showsContributors} onToggle={toggleContributors} />
      )}
      {error !== null && (
        <text fg={palette.gitDeleted} wrapMode="word" flexShrink={0} selectable={false}>
          {error}
        </text>
      )}
    </Modal>
  );
}
