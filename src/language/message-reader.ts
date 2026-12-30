const HEADER_END = "\r\n\r\n";

export function encodeMessage(message: object): string {
  const body = JSON.stringify({ jsonrpc: "2.0", ...message });
  return `Content-Length: ${Buffer.byteLength(body)}${HEADER_END}${body}`;
}

export class MessageReader {
  private _chunks: Buffer[] = [];
  private _size = 0;
  private _needed = 0;

  constructor(private readonly _onMessage: (message: unknown) => void) {}

  read(chunk: Buffer): void {
    this._chunks.push(chunk);
    this._size += chunk.length;
    if (this._size < this._needed) return;

    let buffer = Buffer.concat(this._chunks);
    this._needed = 0;
    for (;;) {
      const headerEnd = buffer.indexOf(HEADER_END);
      if (headerEnd < 0) break;
      const length = Number(/Content-Length: *(\d+)/i.exec(buffer.toString("latin1", 0, headerEnd))?.[1] ?? 0);
      const start = headerEnd + HEADER_END.length;
      if (buffer.length < start + length) {
        this._needed = start + length;
        break;
      }
      const body = buffer.toString("utf8", start, start + length);
      buffer = buffer.subarray(start + length);
      if (length > 0) this._onMessage(JSON.parse(body));
    }
    this._chunks = [buffer];
    this._size = buffer.length;
  }
}
