import { palette } from "../shared/theme";

interface DetailRowProps {
  label: string;
  text: string;
  /** The column of the labels. */
  labelWidth: number;
}

/** A label and its text, in a modal. Long texts go on in the next line. */
export function DetailRow({ label, text, labelWidth }: DetailRowProps) {
  return (
    <box flexDirection="row" flexShrink={0}>
      <text fg={palette.textDim} width={labelWidth} flexShrink={0} selectable={false}>
        {label}
      </text>
      <text fg={palette.text} wrapMode="char" flexGrow={1} flexShrink={1} flexBasis={0} selectable={false}>
        {text}
      </text>
    </box>
  );
}
