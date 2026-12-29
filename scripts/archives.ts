import { inflateRawSync } from "node:zlib";

const ZIP_END = 0x06054b50;
const DEB_HEADER = 60;
const FAT_MAGIC = 0xcafebabe;
const CPU = { x64: 0x01000007, arm64: 0x0100000c };

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function readZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const data = view(bytes);
  let end = bytes.length - 22;
  while (end >= 0 && data.getUint32(end, true) !== ZIP_END) end--;
  if (end < 0) throw new Error("Not a zip file");

  const files = new Map<string, Uint8Array>();
  let entry = data.getUint32(end + 16, true);
  for (let left = data.getUint16(end + 10, true); left > 0; left--) {
    const compressed = data.getUint16(entry + 10, true) !== 0;
    const size = data.getUint32(entry + 20, true);
    const nameLength = data.getUint16(entry + 28, true);
    const skipped = data.getUint16(entry + 30, true) + data.getUint16(entry + 32, true);
    const local = data.getUint32(entry + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + nameLength));
    const start = local + 30 + data.getUint16(local + 26, true) + data.getUint16(local + 28, true);
    const body = bytes.subarray(start, start + size);
    if (!name.endsWith("/")) files.set(name, compressed ? inflateRawSync(body) : body);
    entry += 46 + nameLength + skipped;
  }
  return files;
}

export async function readDeb(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const text = (from: number, length: number) => new TextDecoder().decode(bytes.subarray(from, from + length)).trim();
  let at = "!<arch>\n".length;
  while (at < bytes.length) {
    const size = Number(text(at + 48, 10));
    if (text(at, 16).startsWith("data.tar.zst")) {
      const tar = Bun.zstdDecompressSync(bytes.subarray(at + DEB_HEADER, at + DEB_HEADER + size));
      const files = new Map<string, Uint8Array>();
      for (const [name, file] of await new Bun.Archive(tar).files()) files.set(name, await file.bytes());
      return files;
    }
    at += DEB_HEADER + size + (size % 2);
  }
  throw new Error("No data.tar.zst in the package");
}

export function onlyArchitecture(program: Uint8Array, architecture: keyof typeof CPU): Uint8Array {
  const data = view(program);
  if (data.getUint32(0) !== FAT_MAGIC) return program;
  for (let i = 0; i < data.getUint32(4); i++) {
    const entry = 8 + i * 20;
    if (data.getUint32(entry) !== CPU[architecture]) continue;
    const start = data.getUint32(entry + 8);
    return program.subarray(start, start + data.getUint32(entry + 12));
  }
  throw new Error(`The program has no ${architecture} part`);
}
