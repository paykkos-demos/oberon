import { describe, expect, it } from "bun:test";
import { decodeText, encodeText } from "../src/editor/file-text";

const open = (text: string) => decodeText(Buffer.from(text));
const save = (old: string, text: string) => encodeText(text, open(old)).toString();

describe("the text of a file", () => {
  it("gives back the same bytes, whatever the line breaks and the mark", () => {
    const texts = ["", "a", "a\n", "a\r\nb\r\n", "a\rb", "\uFEFFa\r\n", "\uFEFF", "a\n\r\nb\r\r\nc", "ä€😀\0\x1b\n"];
    for (const text of texts) {
      const file = open(text);
      expect(file.isExact).toBe(true);
      expect(file.text).not.toMatch(/\r|^\uFEFF/);
      expect(save(text, file.text)).toBe(text);
    }
  });

  it("gives new lines the line break of the file", () => {
    expect(save("a\r\nb\r\n", "a\nnew\nb\n")).toBe("a\r\nnew\r\nb\r\n");
    expect(save("\uFEFFa\nb", "a\nb\nc")).toBe("\uFEFFa\nb\nc");
  });

  it("keeps mixed line breaks of unchanged lines, and gives new ones the most common", () => {
    const mixed = "a\r\nb\nc\r\nd\r\ne\n";
    expect(save(mixed, "a\nX\nc\nd\ne\n")).toBe("a\r\nX\nc\r\nd\r\ne\n");
    expect(save(mixed, "a\nb\nc\nnew\nnew\nd\ne\n")).toBe("a\r\nb\nc\r\nnew\r\nnew\r\nd\r\ne\n");
    expect(save(mixed, "a\ne\n")).toBe("a\r\ne\n");
    expect(save(mixed, "")).toBe("");
  });

  it("notices bytes that are not UTF-8", () => {
    expect(decodeText(Buffer.from([0x67, 0x72, 0xfc, 0x6e])).isExact).toBe(false);
    expect(decodeText(Buffer.from("\uFEFFhi", "utf16le")).isExact).toBe(false);
  });
});
