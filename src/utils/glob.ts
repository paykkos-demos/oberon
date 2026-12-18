/**
 * The glob matcher: compiles glob patterns — the syntax VSCode's exclusion
 * settings (`files.exclude`, `search.exclude`) use — into regular
 * expressions, and tests paths against them.
 *
 * ## Syntax
 *
 * A pattern is a `/`-separated list of segments, matched against a
 * `/`-separated path. The supported syntax:
 *
 * - `*`     matches zero or more characters within a segment (never `/`)
 * - `?`     matches exactly one character in a segment
 * - `**`    as a whole segment, matches zero or more path segments,
 *           including none, so a pattern prefixed with `**` matches at
 *           any depth, and at the root
 * - `[...]` a character set; a leading `!` or `^` negates it
 * - `{a,b}` alternation; alternatives can't contain `/`
 *
 * A trailing `**` (`a/**`) matches everything beneath the prefix, at any
 * depth. Matching is case-sensitive and anchored: the pattern must match
 * the entire path.
 */

/** Regex metacharacters that are not glob syntax, escaped for a regex. */
const REGEXP_METACHARACTERS = ".+()?|^$\\";

/**
 * Find the `}` that closes the `{` at `open`, tracking nesting, or -1 when
 * the brace is never closed.
 */
function matchingBrace(segment: string, open: number): number {
  let depth = 0;
  for (let i = open; i < segment.length; i += 1) {
    if (segment[i] === "{") depth += 1;
    else if (segment[i] === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Split on the commas that sit at brace depth zero, so `{a,{b,c}}` splits
 * into the alternatives `a` and `{b,c}` rather than three flat pieces.
 */
function splitAlternatives(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const c of text) {
    if (c === "{") {
      depth += 1;
      current += c;
    } else if (c === "}") {
      depth -= 1;
      current += c;
    } else if (c === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += c;
    }
  }
  parts.push(current);

  return parts;
}

/**
 * Translate one glob segment (no `/`) into the regex source that matches it.
 * Nested braces are handled by recursing into `segmentToRegExpSource`.
 */
function segmentToRegExpSource(segment: string): string {
  let out = "";

  for (let i = 0; i < segment.length; i += 1) {
    const c = segment[i];

    if (c === "*") {
      out += "[^/]*";
    } else if (c === "?") {
      out += "[^/]";
    } else if (c === "[") {
      const close = segment.indexOf("]", i + 1);
      if (close === -1) {
        out += "\\[";
      } else {
        let cls = segment.slice(i + 1, close);
        if (cls.startsWith("!")) cls = `^${cls.slice(1)}`;
        out += `[${cls}]`;
        i = close;
      }
    } else if (c === "{") {
      const close = matchingBrace(segment, i);
      if (close === -1) {
        out += "\\{";
      } else {
        const alts = splitAlternatives(segment.slice(i + 1, close));
        out += `(?:${alts.map(segmentToRegExpSource).join("|")})`;
        i = close;
      }
    } else {
      out += REGEXP_METACHARACTERS.includes(c) ? `\\${c}` : c;
    }
  }

  return out;
}

/**
 * Compile a glob pattern into the regex that matches paths against it. The
 * pattern's segments become the regex's segments, joined by `/`; a whole-`**`
 * segment becomes a repetition over the separator, so it consumes zero or
 * more complete segments.
 */
function compileGlob(pattern: string): RegExp {
  const segments = pattern.split("/");
  let source = "";

  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const last = i === segments.length - 1;

    if (segment === "**") {
      if (last) {
        // A trailing `**` matches everything beneath the prefix, at any depth.
        source += "[\\s\\S]*";
      } else {
        // `**` in the middle matches zero or more whole segments, the
        // separator included, so `a/**/b` also matches `a/b`.
        source += "(?:[^/]+/)*";
      }
    } else {
      source += segmentToRegExpSource(segment);
      if (!last) source += "/";
    }
  }

  return new RegExp(`^${source}$`);
}

/** True if the given `/`-separated path matches the glob pattern. */
export function matchGlob(pattern: string, path: string): boolean {
  return compileGlob(pattern).test(path);
}