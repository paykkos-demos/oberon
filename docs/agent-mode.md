# Agent mode

The agent tab connects Oberon to [opencode](https://opencode.ai). While it is the last pressed tab, the
output and input panels replace the code editor.

| File in `src/agent/` | Role |
|---|---|
| `find-opencode.ts` | Where to look for the program |
| `opencode-server.ts` | Starts the server and sends requests to it |
| `load-models.ts` | Reads the models |
| `agent-store.ts` | The connection, the models and the chosen one |
| `agent-events.ts` | The events of the server that are used |
| `conversation-store.ts` | The conversation: sending, stopping and answering |
| `agent-session.ts`, `session-permissions.ts` | Creating and deleting the session, and what it may do without asking |
| `open-requests.ts`, `permission-text.ts` | What the agent waits for, and the text of the modal |
| `output-items.ts` | Turns events into the parts of the output |
| `question.ts` | The fields of a question, and which one comes next |
| `ConnectionView.tsx` | The content of the tab |
| `ModelField.tsx`, `ModelMenu.tsx`, `model-menu-store.ts` | The dropdown and its list |
| `AgenticView.tsx`, `AgentPanel.tsx` | Both panels, and the frame of one |
| `Output.tsx`, `OutputEntry.tsx` | The scrolling output, and one part of it |
| `use-answer-scroll.ts` | Jumps to the beginning of an answer |
| `AnswerText.tsx`, `Thoughts.tsx` | Colored text, and the hidden reasoning |
| `PermissionView.tsx`, `QuestionView.tsx`, `ChoiceRow.tsx` | What the agent asks, and one option |
| `PermissionModal.tsx` | The modal that asks for a decision |
| `PromptInput.tsx` | The text element of the input, its placeholder and the button |
| `agent-activity.ts` | What the agent is doing, for the [sign on its tab](navigation-panel.md#agent-activity) |
| `use-shift-held.ts` | Whether Shift is held on its own |
| `prompt-store.ts` | The text of the input and its [undo history](code-editor.md#undo-and-redo), both dropped when it is sent |
| `element-ids.ts` | The ids of both texts, for the [clipboard](architecture.md#clipboard-keys) |
| `input-height-store.ts` | The height of the input, and its limits |

`AgentTab` and `AgentArea` in `src/app/` connect the tab and the panels to the stores.

## Connection

Oberon starts its own server with `opencode serve --stdio` on a free port of this computer. It does not use
opencode's background service, which other programs share. This was tested with opencode 2.6.7.

- **It ends with Oberon.** With `--stdio`, the server ends when its input closes, so it does not even outlive a
  crash. `shutdown` ends it with `disconnectAgent`.
- **It has a password.** Each start makes a new one and passes it in `OPENCODE_SERVER_PASSWORD`. Without it,
  every program on the computer could use the server.
- The first line of its output is JSON with the address. If it ends before, the last line of its errors is
  shown.
- `INSTALL_FOLDERS` are searched after `PATH`. An app that was not started from a shell has a short `PATH`. It
  also lacks variables that are only set in the shell, such as API keys.

`AgentTab` connects when agent mode is first opened for a folder. A failed attempt is not repeated until
**Try to connect** is pressed. Each attempt has an `AbortController`: a newer attempt aborts the older one, which
ends its server and drops its answers.

The tab explains that opencode has to be installed only while there is no connection. It is hidden while connecting,
and comes back if the attempt fails or the connection ends.

## Models

The server has no models right after its start and fills the list a moment later. `loadModels` asks until
two answers in a row have the same number, for up to 8 seconds. The chosen model is the one from before,
or else the one that opencode is configured to use.

OpenTUI's select element has no hover effect, so the dropdown is built by hand. `ModelMenu` is part of
`CodeTreeView`, or the panels would be drawn over it. It shows up to 12 models and scrolls to the highlighted
one. The keys are those of the [other menus](architecture.md#keyboard).

## Conversation

The first message creates a session of opencode with the chosen model. Later ones set the model again, because it may have
changed. Another folder starts a new conversation. After a reconnect in the same folder, the session goes on.

`subscribe` reads the events of the server (`/api/event`). It starts before the first message, because events
are not repeated. `applyEvent` turns each into a change of the list of `OutputItem`s, so the output is never
read again as a whole. An `ended` event has the full text and replaces what the deltas had built.

- **Permissions and questions** wait for the user, and the agent waits with them. `updateQuestion` sends a form
  once its last field is answered. Agents started by the agent have sessions of their own: their text is left out, but
  their questions are shown, or they would wait forever.
- A field that takes text is answered in the input. `submit` checks for one before it sends a message.
- When the agent stops, `settle` closes everything that is still open.

### Permissions

opencode edits files and runs commands without asking by default. `askBeforeChanges` takes the rules of the agent and
turns every "allow" into "ask", except for the actions in `HARMLESS`. Shell commands and unknown tools ask too, because they can
change files. Rules that forbid something stay. The session passes its rules on to the agents that it starts.

`PermissionModal` shows the request in a [modal](architecture.md#modals). **Allow** answers opencode with "once", and the agent goes on.
A denial has a message for the agent, so that it goes on without the change. Without one, it would stop.
**Deny** is preselected, and the modal takes no key while the user is [still typing](architecture.md#keys-in-a-modal).
If the answer cannot be sent, the request counts as closed, or the modal would lock the app.

With **Allow everything for this session** ticked, Allow calls `allowAll`. It sets `isAllAllowed`, answers everything that is open, and from then
on the listener answers each request as it arrives, before a modal comes up. This includes agents started by the agent. The output still lists each
request. Rules that forbid something are not affected, because opencode does not ask then.

- `isAllAllowed` is part of the conversation, so a reset, another folder or a restart of Oberon ends it. Stop does not.
- opencode's own answer "always" is not used. It saves the permission for the project, so it would outlive the session.

### Reset

There is one session at a time. **Reset session** in the tab asks in a modal, then stops the agent, deletes the session in opencode
and empties the output. The next message creates a new session. Late events of the old one are ignored.

### Colors and scrolling

OpenTUI's Markdown element is [left out of the apps](standalone-apps.md), so `coloredText` colors answers with the
[highlighter of the editor](syntax-highlighting.md). Markdown keeps its marks, as in the editor.

The scroll box follows new text at its end by itself (`stickyScroll`), until the user scrolls up. `useAnswerScroll` adds two
jumps:

- **To the beginning of the answer** once the agent has finished (`isFinished`), so that a long one can be read from the
  top. The answer is the text after the last tool. Without one, the output stays at its end. If another tab is open, the jump waits until the user comes back,
  because a hidden output has no layout. Someone who has scrolled up on the agent tab, even right after the end, stays where they are.
- **To the end** when the user sends something, so that the output follows again.

## Output and input

`isAgentMode` in the navigation store decides which side is shown. It uses `lastTab`, so agent mode stays on while
the navigation panel is collapsed. The editor and `AgenticView` both stay mounted and only change their
`visible`, so text, caret and scroll position survive.

- Both are panels of their own in the focus store: `agent-output` and `agent-input`.
- Dragging the [borders between them](architecture.md#panel-sizes) changes the height of the input, which starts with four lines. The output takes the
  rest. `fitInputHeight` limits a drag, so that the output keeps three lines and the input four. In a low window,
  the layout shrinks the input to the same limits, and the chosen height comes back with the space.
- `AgenticView` has `flexBasis={0}`, so its height comes from the window. Otherwise, a change of the width would size it by the
  conversation and push the input out of the window.
- Enter makes a new line. Shift+Enter presses the button, whether it is Send or Stop, in terminals that tell it from Enter.
- While the input has the focus, Shift gives the button the orange frame (`useShiftHeld`). Shift on its own is only reported in the
  stricter keyboard mode of [the links](code-editor.md#links), which can lose characters typed with Option. So any key turns the mode
  off, and it comes back 400 ms after a key that is never typed with Option. While typing, Shift does not count.
- The button is at the lower right of the input.
- `WorkingLight` (in `src/shared/`) runs back and forth in the free row above the button while the agent works, but not while it waits for the user. It
  is only mounted then, so nothing is redrawn at other times. The scrollbar is between it and the text.
- The input is an `IndependentScrollEditor` without highlighting. Its lines wrap, so it needs no
  horizontal scrollbar: `contentWidth` is 0 then.
- With wrapped lines, the row of the caret on screen differs from its row in the text.
  `_isWrappedCaretVisible` therefore compares its offset with the start of the first visible row.
