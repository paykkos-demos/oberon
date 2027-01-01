// Stands in for `opencode serve --stdio`. `FAKE_OPENCODE` says how it behaves.
import fs from "node:fs";

const mode = process.env.FAKE_OPENCODE ?? "";
if (mode === "broken") {
  console.error("loading\nError: bad config");
  process.exit(1);
}
fs.writeFileSync(process.env.FAKE_OPENCODE_PID!, String(process.pid));

const model = (providerID: string, id: string, name: string, enabled = true) => ({ providerID, id, name, enabled });
const MODELS = [model("zed", "z1", "Zeta"), model("acme", "b", "Beta"), model("acme", "a", "Alpha"), model("acme", "x", "Off", false)];
const login = `Basic ${btoa(`opencode:${process.env.OPENCODE_SERVER_PASSWORD}`)}`;
let questions = 0;
let messages = 0;
/** The permissions that the agent waits for. */
const asked = new Set<string>();

let report: (event: object) => void = () => {};
const send = (type: string, data: object = {}) =>
  report({ type, data: { sessionID: "ses_1", assistantMessageID: `msg_${messages}`, ordinal: 0, ...data } });
const say = (text: string) => {
  send("session.text.delta", { delta: text.slice(0, 3) });
  send("session.text.ended", { text });
  send("session.execution.succeeded");
};
const FIELDS = [
  { key: "color", type: "string", description: "Which color?", options: [{ value: "r", label: "Red" }, { value: "g", label: "Green" }], custom: true },
  { key: "shade", type: "string", description: "Which red?", when: [{ key: "color", op: "eq", value: "r" }] },
  { key: "sizes", type: "multiselect", description: "Which sizes?", options: [{ value: "s", label: "Small" }, { value: "l", label: "Large" }] },
];

const askToEdit = (id: string, path: string, sessionID = "ses_1") => {
  asked.add(id);
  const metadata = { files: [{ patch: `--- ${path}\n+++ ${path}\n@@ -1 +1 @@\n-old\n+new\n` }] };
  send("permission.asked", { id, sessionID, action: "edit", resources: [path], save: ["*"], metadata });
};

/** What the agent does with a message. */
function answer(text: string): void {
  messages += 1;
  send("session.execution.started");
  if (text === "ask") send("form.created", { form: { id: "frm_1", sessionID: "ses_1", fields: FIELDS } });
  else if (text === "edit") {
    send("session.tool.input.started", { id: `call_${messages}`, name: "write" });
    send("session.tool.called", { id: `call_${messages}`, input: { content: "x", path: "a.txt" } });
    askToEdit(`per_${messages}`, "a.txt");
  } else if (text === "edit twice") {
    // The second one is from an agent that this one started.
    askToEdit(`per_${messages}a`, "a.txt");
    askToEdit(`per_${messages}b`, "b.txt", "ses_2");
  } else if (text === "fail") send("session.execution.failed", { error: { message: "The model is not available." } });
  else if (text === "wait") send("session.text.delta", { delta: "Once upon" });
  else {
    send("session.reasoning.ended", { text: "The user said something." });
    say(`You said **${text}**.`);
  }
}

async function handleSession(method: string, pathname: string, body: () => Promise<unknown>): Promise<Response> {
  const sent = method === "POST" && !pathname.endsWith("interrupt") ? ((await body()) as Record<string, unknown>) : {};
  const [, , , session, action, id] = pathname.split("/");
  fs.appendFileSync(`${process.env.FAKE_OPENCODE_PID}.log`, `${method} ${session === "ses_2" ? "ses_2 " : ""}${action ?? "session"} ${JSON.stringify(sent)}\n`);
  if (action === undefined) return Response.json({ data: { id: "ses_1" } });
  // The events must not come before the answer to the request.
  setTimeout(() => {
    if (action === "prompt") answer(String(sent.text));
    if (action === "interrupt") send("session.execution.interrupted");
    if (action === "permission") {
      send("permission.replied", { requestID: id, reply: sent.decision });
      asked.delete(id);
      if (sent.decision === "reject") send("session.tool.failed", { id: `call_${messages}`, error: { message: "Not allowed." } });
      else send("session.tool.success", { id: `call_${messages}` });
      if (asked.size === 0) say("Done.");
    }
    if (action === "form") {
      send(method === "DELETE" ? "form.cancelled" : "form.replied", { id });
      say("Thanks.");
    }
  }, 20);
  const isRejected = action === "form" && JSON.stringify(sent).includes("bad");
  return isRejected ? Response.json({ message: "Invalid answer" }, { status: 400 }) : new Response(null, { status: 204 });
}

function eventStream(): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start: (controller) => {
      report = (event) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      report({ type: "server.connected", data: {} });
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream" } });
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  idleTimeout: 0,
  fetch: (request) => {
    const { pathname, searchParams } = new URL(request.url);
    if (request.headers.get("authorization") !== login) return new Response("", { status: 401 });
    if (pathname === "/api/event") return eventStream();
    if (pathname.startsWith("/api/session")) return handleSession(request.method, pathname, () => request.json());
    if (searchParams.get("location[directory]") !== process.cwd()) return new Response("", { status: 400 });
    if (pathname === "/api/agent") {
      const permissions = [{ action: "*", resource: "*", effect: "allow" }];
      return Response.json({ data: [{ id: "build", mode: "primary", permissions }] });
    }
    // Like the real one, it knows no models at first.
    if (pathname === "/api/model") return Response.json({ data: mode === "empty" || ++questions < 2 ? [] : MODELS });
    if (pathname === "/api/model/default") return Response.json({ data: mode === "empty" ? null : MODELS[1] });
    return Response.json({ data: [{ id: "acme", name: "Acme" }] });
  },
});
console.log(JSON.stringify({ url: server.url.origin }));
process.stdin.on("end", () => process.exit(0)).resume();
