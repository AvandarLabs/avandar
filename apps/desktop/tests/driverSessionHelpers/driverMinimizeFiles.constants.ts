/**
 * Files in the run folder that minimize the window: the request of
 * `minimizeWindow`, and the two answers of the native fixture.
 */
export const MINIMIZE_FILES = {
  /** Written by the spec to ask for a minimized window. */
  request: "request-minimize",
  /** Written by the fixture once the window is minimized. */
  minimized: "minimized",
  /** Written by the fixture once the window has the focus again. */
  restored: "focused",
} as const;
