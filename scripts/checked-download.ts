import { basename } from "node:path";

/** Downloads a file and compares it with a list of SHA-256 checksums from the same place. */
export async function downloadChecked(url: string, file: string, checksums: string): Promise<void> {
  console.log(`Downloading ${basename(url)}`);
  const [download, list] = await Promise.all([fetch(url), fetch(checksums)]);
  if (!download.ok || !list.ok) throw new Error(`Downloading ${url} failed`);
  const bytes = await download.bytes();
  const lines = (await list.text()).trim().split("\n");
  // One line per file: the checksum, then the name, which may start with "*" or a folder.
  const line = lines.find((each) => each.split(/[\s*/]+/).at(-1) === basename(url));
  const actual = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (line?.split(/\s/)[0] !== actual) throw new Error(`${url} does not have the expected checksum`);
  await Bun.write(file, bytes);
}
