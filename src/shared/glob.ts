const REGEXP_METACHARACTERS = ".+()?|^$\\";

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

/** Splits at the commas outside of braces. */
export function splitAlternatives(text: string): string[] {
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

const compiled = new Map<string, RegExp>();

/** Throws if the pattern has a broken [group]. */
export function compileGlob(pattern: string): RegExp {
  const known = compiled.get(pattern);
  if (known) return known;
  const segments = pattern.split("/");
  let source = "";

  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const last = i === segments.length - 1;

    if (segment === "**") {
      if (last) {
        source += "[\\s\\S]*";
      } else {
        source += "(?:[^/]+/)*";
      }
    } else {
      source += segmentToRegExpSource(segment);
      if (!last) source += "/";
    }
  }

  const expression = new RegExp(`^${source}$`);
  compiled.set(pattern, expression);
  return expression;
}

export function matchGlob(pattern: string, path: string): boolean {
  return compileGlob(pattern).test(path);
}
