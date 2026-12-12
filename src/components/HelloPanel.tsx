/**
 * The centered "hello world" panel.
 *
 * A rounded, titled box that shrink-wraps its content: a large ASCII
 * "Hello, World!" headline rendered with the `grid` font, above a muted quit
 * hint. Because the box has no explicit width, it sizes itself to the widest
 * child (the ASCII headline) and the parent flexbox centers it, so the panel
 * never stretches to the terminal's full width.
 */
export function HelloPanel() {
  return (
    <box
      border
      borderStyle="rounded"
      borderColor="#7aa2f7"
      title=" oberon "
      titleColor="#7aa2f7"
      titleAlignment="center"
      backgroundColor="#16161e"
      flexDirection="column"
      alignItems="center"
      gap={1}
      paddingX={3}
      paddingY={1}
    >
      <ascii-font text="Hello, World!" font="grid" color="#7aa2f7" />
      <text fg="#565f89" textAlign="center">
        press q or Ctrl+C to quit
      </text>
    </box>
  );
}
