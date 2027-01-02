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
  // Thick, and from edge to edge, because they are only one row high on their buttons.
  fetch: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M28.7 20.6A14 14 0 1 1 23.2 5.5L26.3 1.2L29.9 17.2L17.1 14.3L20.1 10.0A8.6 8.6 0 1 0 23.5 19.2z"/></svg>`,
  push: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 1L30.5 16H22v15H10V16H1.5z"/></svg>`,
  pull: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 31L1.5 16H10V1h12v15h8.5z"/></svg>`,
  // For the list of changed files.
  add: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M13 3h6v10h10v6H19v10h-6V19H3v-6h10z"/></svg>`,
  unstage: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M3 13h26v6H3z"/></svg>`,
  revert: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M12 1.5L1.5 11L12 20.5V14H20A5 5 0 0 1 20 24H8V30H20A11 11 0 0 0 20 8H12z"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M8.5 4L16 11.5L23.5 4L28 8.5L20.5 16L28 23.5L23.5 28L16 20.5L8.5 28L4 23.5L11.5 16L4 8.5z"/></svg>`,
  unsaved: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="11"/></svg>`,
  // The arrows before everything that opens and closes.
  closed: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M8 4.6Q8 2 10.2 3.4L26.4 14.6Q28.4 16 26.4 17.4L10.2 28.6Q8 30 8 27.4z"/></svg>`,
  open: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M27.4 8Q30 8 28.6 10.2L17.4 26.4Q16 28.4 14.6 26.4L3.4 10.2Q2 8 4.6 8z"/></svg>`,
  allClosed: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M1 5L15 16L1 27zM17 5L31 16L17 27z"/></svg>`,
  allOpen: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M5 1L16 15L27 1zM5 17L16 31L27 17z"/></svg>`,
  // The arrows of the scrollbars, which are one cell wide. A cell is about half as wide as high.
  barUp: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 32"><path d="M8 9L14.5 23H1.5z"/></svg>`,
  barDown: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 32"><path d="M8 23L1.5 9H14.5z"/></svg>`,
  barLeft: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 32"><path d="M2 16L14 8.5V23.5z"/></svg>`,
  barRight: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 32"><path d="M14 16L2 23.5V8.5z"/></svg>`,
};
