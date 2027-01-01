import { create } from "zustand";
import type { AgentEvent, Decision } from "./agent-events";
import { agentRequest, chosenModel, createSession, deleteSession } from "./agent-session";
import { setEventListener, useAgentStore } from "./agent-store";
import { typedQuestion } from "./open-requests";
import { addNote, applyEvent, settle, type OutputItem, type PermissionItem, type QuestionItem } from "./output-items";
import { answerField, answerFromText, startQuestion, type Question } from "./question";

export interface Conversation {
  items: OutputItem[];
  isRunning: boolean;
  /** Whether the agent finished the last message. Not if it was stopped, or failed. */
  isFinished: boolean;
  /** The session of opencode, or null before the first message. */
  sessionID: string | null;
  /** Whether everything that the agent asks for is allowed until this session ends. */
  isAllAllowed: boolean;
  /** Whether the user is asked if the session should be reset. */
  isResetAsked: boolean;
}

export interface ConversationStore extends Conversation {
  /** Answers the open question if it takes text, or else sends a message. Returns whether it did. */
  submit: (text: string) => boolean;
  stop: () => void;
  decide: (id: string, decision: Decision) => void;
  /** Allows what the agent asks for now, and everything that it asks for later in this session. */
  allowAll: () => void;
  /** Changes an open question, and sends the answer once all of its fields are done. */
  updateQuestion: (id: string, update: (question: Question) => Question) => void;
  dismissQuestion: (id: string) => void;
  askReset: (isAsked: boolean) => void;
  /** Deletes the conversation, so that the next message starts a new one. */
  reset: () => void;
}

export const NO_CONVERSATION: Conversation = {
  items: [],
  isRunning: false,
  isFinished: false,
  sessionID: null,
  isAllAllowed: false,
  isResetAsked: false,
};

/** Tells the agent to go on without what was denied. Without a message, it would stop. */
const DENIED = "The user does not allow this. Go on without it, and do not try it in another way.";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const useConversationStore = create<ConversationStore>((set, get) => {
  const showError = (error: unknown) => set(({ items }) => ({ items: addNote(items, messageOf(error), true) }));

  const send = async (text: string) => {
    const root = useAgentStore.getState().root ?? "";
    // A reset or another folder replaces the message, and with it this conversation.
    const message = get().items.at(-1);
    const isCurrent = () => message !== undefined && get().items.includes(message);
    try {
      let { sessionID } = get();
      if (sessionID === null) {
        sessionID = await createSession(root);
        if (!isCurrent()) return await deleteSession(sessionID);
        set({ sessionID });
      } else {
        await agentRequest("POST", `/api/session/${sessionID}/model`, { model: chosenModel() });
      }
      if (isCurrent()) await agentRequest("POST", `/api/session/${sessionID}/prompt`, { text });
    } catch (error) {
      if (!isCurrent()) return;
      showError(error);
      set({ isRunning: false });
    }
  };

  return {
    ...NO_CONVERSATION,

    submit: (text) => {
      const { items, isRunning, updateQuestion } = get();
      const asked = typedQuestion(items);
      if (text.trim() === "" || useAgentStore.getState().status !== "connected") return false;
      if (asked) {
        const value = answerFromText(asked.question, text.trim());
        if (value === null) return false;
        updateQuestion(asked.id, (question) => answerField(question, value));
        return true;
      }
      if (isRunning || useAgentStore.getState().modelKey === null) return false;
      const message: OutputItem = { kind: "user", id: crypto.randomUUID(), text: text.trim() };
      set({ items: [...items, message], isRunning: true, isFinished: false });
      void send(text.trim());
      return true;
    },

    stop: () => {
      const { sessionID } = get();
      if (sessionID !== null) agentRequest("POST", `/api/session/${sessionID}/interrupt`).catch(showError);
    },

    decide: (id, decision) => {
      const item = get().items.find((each) => each.kind === "permission" && each.id === id);
      if (item?.kind !== "permission" || item.decision !== null) return;
      const setDecision = (value: PermissionItem["decision"]) =>
        set(({ items }) => ({ items: items.map((each) => (each.id === id ? { ...item, decision: value } : each)) }));
      setDecision(decision);
      const body = { decision, message: decision === "reject" ? DENIED : undefined };
      agentRequest("POST", `/api/session/${item.sessionID}/permission/${id}/reply`, body).catch((error: unknown) => {
        // Not open again: a modal that cannot be answered would lock the app.
        setDecision("closed");
        showError(error);
      });
    },

    allowAll: () => {
      set({ isAllAllowed: true });
      // Agents that work at the same time may have asked too.
      for (const item of get().items) {
        if (item.kind === "permission" && item.decision === null) get().decide(item.id, "once");
      }
    },

    updateQuestion: (id, update) => {
      const item = get().items.find((each) => each.kind === "question" && each.id === id);
      if (item?.kind !== "question" || item.status !== "open") return;
      const show = (next: QuestionItem) =>
        set(({ items }) => ({ items: items.map((each) => (each.id === id ? next : each)) }));
      const question = update(item.question);
      const isComplete = question.index >= question.fields.length;
      show({ ...item, question, status: isComplete ? "answered" : "open" });
      if (!isComplete) return;
      const { answer, fields } = question;
      agentRequest("POST", `/api/session/${item.sessionID}/form/${id}/reply`, { answer }).catch((error: unknown) => {
        // Asks from the start, because the server does not take this answer.
        show({ ...item, question: startQuestion(fields) });
        showError(error);
      });
    },

    dismissQuestion: (id) => {
      const item = get().items.find((each) => each.kind === "question" && each.id === id);
      if (item?.kind !== "question" || item.status !== "open") return;
      agentRequest("DELETE", `/api/session/${item.sessionID}/form/${id}`).catch(showError);
    },

    askReset: (isResetAsked) => set({ isResetAsked }),

    reset: () => {
      const { sessionID } = get();
      set(NO_CONVERSATION);
      if (sessionID !== null) deleteSession(sessionID).catch(showError);
    },
  };
});

setEventListener((event: AgentEvent) => {
  const { sessionID, items, isAllAllowed, decide } = useConversationStore.getState();
  // The rest of a session that was reset.
  if (sessionID === null) return;
  // Agents that this one started have sessions of their own. Only their questions are shown.
  const isOther = "sessionID" in event.data && event.data.sessionID !== sessionID;
  if (isOther && event.type.startsWith("session.")) return;
  const isEnd = /^session\.execution\.(succeeded|failed|interrupted)$/.test(event.type);
  const end = isEnd && { isRunning: false, isFinished: event.type === "session.execution.succeeded" };
  useConversationStore.setState({ items: applyEvent(items, event), ...end });
  // At once, so that no modal comes up. Not "always", which opencode would remember after the session.
  if (isAllAllowed && event.type === "permission.asked") decide(event.data.id, "once");
});

useAgentStore.subscribe((agent, before) => {
  if (agent.root !== before.root) useConversationStore.setState(NO_CONVERSATION);
  else if (agent.status !== before.status && useConversationStore.getState().isRunning) {
    useConversationStore.setState(({ items }) => ({ items: settle(items), isRunning: false }));
  }
});
