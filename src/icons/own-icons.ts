/** Icons that `seti-ui` does not have. They are drawn on the same 32 by 32 canvas. */
export const ownIcons: Partial<Record<string, string>> = {
  // A robot's head: antenna, face with cut-out eyes and mouth, and ears.
  agent: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill-rule="evenodd" d="${[
    "M16 1.5a2.5 2.5 0 0 1 1.3 4.6V9H24a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3h6.7V6.1A2.5 2.5 0 0 1 16 1.5z",
    "M11.5 14a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z",
    "M20.5 14a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z",
    "M11 22.5h10v2.5H11z",
    "M1 15h2.5v8H1z",
    "M28.5 15H31v8h-2.5z",
  ].join("")}"/></svg>`,
};
