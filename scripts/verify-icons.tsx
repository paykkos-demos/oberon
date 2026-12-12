import { iconSourceForFile, iconSourceForDirectory } from "../src/utils/icons";

/**
 * Verifies the icon pipeline end-to-end: each Seti icon rasterizes to a valid
 * PNG (with the right magic bytes), distinct extensions map to distinct icon
 * bytes, and the per-(icon, size) cache returns a stable reference so `<image>`'s
 * reference equality on `set source` skips re-decoding on re-render.
 */
async function main() {
  // 1. The icon module returns valid PNG bytes for the sample files.
  const samples: Array<[string, Uint8Array | undefined]> = [
    ["package.json", iconSourceForFile("package.json")],
    ["tsconfig.json", iconSourceForFile("tsconfig.json")],
    ["README.md", iconSourceForFile("README.md")],
    [".gitignore", iconSourceForFile(".gitignore")],
    ["index.ts", iconSourceForFile("index.ts")],
    ["App.tsx", iconSourceForFile("App.tsx")],
    ["components/", iconSourceForDirectory()],
  ];

  let allValid = true;
  for (const [name, bytes] of samples) {
    const ok =
      bytes !== undefined &&
      bytes.length > 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    if (!ok) allValid = false;
    console.log(
      `${ok ? "PASS" : "FAIL"}  ${name.padEnd(16)} ${bytes ? `${bytes.length} bytes` : "undefined"}`,
    );
  }

  // 2. Different extensions map to different icon bytes (the extension -> Seti
  // icon mapping actually resolves to distinct glyphs, not a single shared blob).
  const distinct: Array<[string, string]> = [
    ["a.ts", "a.js"],
    ["a.ts", "a.json"],
    ["a.md", "a.py"],
    ["a.css", "a.scss"],
  ];
  for (const [x, y] of distinct) {
    const bx = iconSourceForFile(x);
    const by = iconSourceForFile(y);
    const differ =
      bx !== undefined && by !== undefined && !bytesEqual(bx, by);
    if (!differ) allValid = false;
    console.log(
      `${differ ? "PASS" : "FAIL"}  ${x.padEnd(8)} != ${y}`,
    );
  }

  // 3. A few files that must share an icon (same extension) produce identical
  // bytes, and memoization returns the same reference (so `<image>`'s reference
  // equality on `set source` skips re-decoding on re-render).
  const tsA = iconSourceForFile("one.ts");
  const tsB = iconSourceForFile("two.ts");
  const sameExtension = bytesEqual(tsA, tsB);
  const memoized = tsA === tsB;
  if (!sameExtension || !memoized) allValid = false;
  console.log(
    `${sameExtension ? "PASS" : "FAIL"}  same-extension files share icon bytes`,
  );
  console.log(`${memoized ? "PASS" : "FAIL"}  memoization returns identical reference`);

  console.log(
    allValid
      ? "\nAll icon-pipeline checks passed."
      : "\nIcon failure.",
  );
  process.exit(allValid ? 0 : 1);
}

/** Compare two byte buffers for equality. */
function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});