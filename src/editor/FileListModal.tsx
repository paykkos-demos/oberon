import type { ButtonProps } from "../shared/Button";
import { Modal } from "../shared/Modal";
import { PathList } from "../shared/PathList";
import { listedPath } from "../shared/short-path";
import { palette } from "../shared/theme";

interface FileListModalProps {
  label: string;
  text: string;
  paths: readonly string[];
  /** The open folder, which the paths of its files start at. */
  root: string;
  error?: string | null;
  buttons: ButtonProps[];
}

/** Asks something about files, and lists all of them. */
export function FileListModal({ label, text, paths, root, error = null, buttons }: FileListModalProps) {
  const rows = paths.map((file) => listedPath(file, root));
  return (
    <Modal label={label} buttons={buttons}>
      <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
        {text}
      </text>
      <PathList rows={rows} width={Math.max(0, ...rows.map((row) => Bun.stringWidth(row)))} />
      {error !== null && (
        <text fg={palette.gitDeleted} wrapMode="word" flexShrink={0} selectable={false}>
          {error}
        </text>
      )}
    </Modal>
  );
}
