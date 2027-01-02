/** How long no key may be pressed before a modal that comes up by itself takes one. */
export const QUIET_MS = 500;

/** Holds back the keys of somebody who was typing when a modal came up, until they pause. */
export function createQuietGuard(): () => boolean {
  let last = performance.now();
  let isQuiet = false;
  return () => {
    const now = performance.now();
    isQuiet ||= now - last >= QUIET_MS;
    last = now;
    return isQuiet;
  };
}
