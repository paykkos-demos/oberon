import { spawn, type ChildProcess } from "node:child_process";
import { pathToFileURL } from "node:url";
import { languageId } from "./code-files";
import { encodeMessage, MessageReader } from "./message-reader";

export interface OpenFile {
  path: string;
  content: string;
}

interface Message {
  id?: number;
  method?: string;
  params?: { items?: Array<{ section?: string }> };
  result?: unknown;
}

const CAPABILITIES = {
  general: { positionEncodings: ["utf-16"] },
  workspace: { configuration: true },
  textDocument: {
    definition: { linkSupport: true },
    hover: { contentFormat: ["markdown"] },
    completion: {
      completionItem: { labelDetailsSupport: true, resolveSupport: { properties: ["additionalTextEdits"] } },
      completionList: { itemDefaults: ["editRange"] },
    },
  },
};

const SETTINGS: Partial<Record<string, object>> = {
  "js/ts": { tsserver: { automaticTypeAcquisition: { enabled: false } } },
};

export class LanguageServer {
  running = true;
  private readonly _process: ChildProcess;
  private readonly _ready: Promise<unknown>;
  private readonly _answers = new Map<number, (result: unknown) => void>();
  private readonly _files = new Map<string, { version: number; content: string }>();
  private _lastId = 0;

  constructor(program: string, readonly root: string) {
    this._process = spawn(program, ["--lsp", "--stdio"], { cwd: root, stdio: ["pipe", "pipe", "ignore"] });
    const reader = new MessageReader((message) => this._receive(message as Message));
    this._process.stdout?.on("data", (chunk: Buffer) => reader.read(chunk));
    this._process.stdin?.on("error", () => this.stop());
    this._process.on("error", () => this.stop());
    this._process.on("exit", () => this.stop());

    const uri = pathToFileURL(root).href;
    this._ready = this._ask("initialize", {
      processId: process.pid,
      rootUri: uri,
      workspaceFolders: [{ uri, name: "root" }],
      capabilities: CAPABILITIES,
    }).then(() => this._send({ method: "initialized", params: {} }));
  }

  async request(method: string, params: object, files: OpenFile[]): Promise<unknown> {
    await this._ready;
    this._sync(files);
    return this._ask(method, params);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this._process.kill();
    for (const answer of this._answers.values()) answer(null);
    this._answers.clear();
  }

  private _send(message: Message | object): void {
    if (this.running) this._process.stdin?.write(encodeMessage(message));
  }

  private _ask(method: string, params: object): Promise<unknown> {
    if (!this.running) return Promise.resolve(null);
    const id = ++this._lastId;
    return new Promise((resolve) => {
      this._answers.set(id, resolve);
      this._send({ id, method, params });
    });
  }

  private _receive({ id, method, params, result }: Message): void {
    if (id === undefined) return;
    if (method === undefined) {
      this._answers.get(id)?.(result ?? null);
      this._answers.delete(id);
      return;
    }
    const isSettings = method === "workspace/configuration";
    const settings = params?.items?.map(({ section }) => SETTINGS[section ?? ""] ?? null);
    this._send({ id, result: isSettings ? (settings ?? []) : null });
  }

  private _sync(files: OpenFile[]): void {
    const open = new Set<string>();
    for (const { path, content } of files) {
      const language = languageId(path);
      if (language === undefined) continue;
      const uri = pathToFileURL(path).href;
      open.add(uri);
      const known = this._files.get(uri);
      if (known?.content === content) continue;
      const version = (known?.version ?? 0) + 1;
      this._files.set(uri, { version, content });
      if (known) {
        const params = { textDocument: { uri, version }, contentChanges: [{ text: content }] };
        this._send({ method: "textDocument/didChange", params });
      } else {
        const textDocument = { uri, languageId: language, version, text: content };
        this._send({ method: "textDocument/didOpen", params: { textDocument } });
      }
    }
    for (const uri of this._files.keys()) {
      if (open.has(uri)) continue;
      this._files.delete(uri);
      this._send({ method: "textDocument/didClose", params: { textDocument: { uri } } });
    }
  }
}
