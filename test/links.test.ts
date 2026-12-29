import { describe, expect, it } from "bun:test";
import { findLinks } from "../src/highlighting/find-links";

const urls = (line: string) => findLinks(line).map((link) => link.url);

describe("findLinks", () => {
  it("finds the target of a Markdown link and where it starts", () => {
    expect(findLinks("see [docs](https://a.b/c)")).toEqual([{ url: "https://a.b/c", start: 11 }]);
  });

  it("separates links that touch", () => {
    expect(urls("[a](https://a.b)[c](https://d.e)")).toEqual(["https://a.b", "https://d.e"]);
  });

  it("keeps brackets that belong to the URL", () => {
    expect(urls("https://en.wiki/Foo_(bar)")).toEqual(["https://en.wiki/Foo_(bar)"]);
  });

  it("drops the punctuation and markup around a URL", () => {
    expect(urls("Go to https://a.b/c. Or <https://d.e>, **https://f.g** and `https://h.i`!")).toEqual([
      "https://a.b/c",
      "https://d.e",
      "https://f.g",
      "https://h.i",
    ]);
  });

  it("reads table cells, queries and mail addresses", () => {
    expect(urls("|https://a.b/?q=1&r=2#top|mailto:me@a.b|")).toEqual(["https://a.b/?q=1&r=2#top", "mailto:me@a.b"]);
  });

  it("ignores other schemes, relative paths and a bare scheme", () => {
    expect(urls("[a](docs/a.md) file:///etc/passwd javascript:alert(1) https://")).toEqual([]);
  });
});
