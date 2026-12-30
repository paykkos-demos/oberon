import type { BunPlugin } from "bun";

const PARSER_FILES = [
  /@opentui[\\/]core[\\/]assets[\\/].+\.(wasm|scm)$/,
  /@opentui[\\/]core[\\/]parser\.worker\.js$/,
  /web-tree-sitter[\\/].+\.wasm$/,
];

export const unusedBunFeatures: Bun.Build.TrimFeature[] = [
  "brotli",
  "bundler",
  "image",
  "inspector",
  "profiler",
  "redis",
  "serve",
  "shell",
  "sql",
  "sqlite",
  "temporal",
  "test",
  "webassembly",
];

export const withoutTreeSitter: BunPlugin = {
  name: "without-tree-sitter",
  setup(build) {
    for (const filter of PARSER_FILES) {
      build.onLoad({ filter }, () => ({ contents: 'export default "";', loader: "js" }));
    }
  },
};
