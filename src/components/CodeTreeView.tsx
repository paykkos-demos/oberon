/**
 * The "code tree" view: two panels arranged horizontally — a file tree on the
 * left and a code editor on the right.
 *
 * Both panels are indicators only: they show the shape of a real editor (a
 * titled, bordered pane with representative placeholder content) but are not
 * functional. The layout is a flex row, so the two panes split the terminal
 * width; the tree is given a smaller share than the editor.
 */
export function CodeTreeView() {
  return (
    <box
      width="100%"
      height="100%"
      flexDirection="row"
      gap={1}
      backgroundColor="#1a1b26"
    >
      {/* Left: file tree indicator */}
      <box
        border
        borderStyle="rounded"
        borderColor="#565f89"
        title=" file tree "
        titleColor="#565f89"
        titleAlignment="center"
        backgroundColor="#16161e"
        flexDirection="column"
        paddingX={1}
        paddingY={0}
        flexShrink={0}
        width="30%"
      >
        <text fg="#565f89">src/</text>
        <text fg="#c0caf5">  index.ts</text>
        <text fg="#c0caf5">  App.tsx</text>
        <text fg="#565f89">  components/</text>
        <text fg="#c0caf5">    Button.tsx</text>
        <text fg="#c0caf5">    WelcomeView.tsx</text>
        <text fg="#c0caf5">    CodeTreeView.tsx</text>
      </box>

      {/* Right: code editor indicator */}
      <box
        border
        borderStyle="rounded"
        borderColor="#7aa2f7"
        title=" code editor "
        titleColor="#7aa2f7"
        titleAlignment="center"
        backgroundColor="#16161e"
        flexDirection="column"
        paddingX={1}
        paddingY={0}
        flexGrow={1}
      >
        <text fg="#565f89">// select a file to start editing</text>
        <text fg="#565f89">// </text>
      </box>
    </box>
  );
}