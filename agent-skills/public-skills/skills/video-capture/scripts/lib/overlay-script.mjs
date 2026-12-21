import { readFileSync } from "node:fs";

/** The modes a video can be recorded in. `showcase` is the default. */
export const MODES = ["showcase", "bug"];

const PLACEMENT_SOURCE = readFileSync(
  new URL("./placement.mjs", import.meta.url),
  "utf8",
);
const OVERLAY_SOURCE = readFileSync(
  new URL("../overlay.js", import.meta.url),
  "utf8",
);

/**
 * Builds the init script injected into every recorded page: one IIFE that
 * declares the mode, inlines the placement logic, then runs the overlay.
 */
export function buildOverlayScript(mode) {
  if (!MODES.includes(mode)) {
    throw new Error(`Unknown mode "${mode}". Use one of: ${MODES.join(", ")}.`);
  }
  const placement = PLACEMENT_SOURCE.replace(/^export /gm, "");
  return `(() => {\nconst VIDEO_CAPTURE_MODE = ${JSON.stringify(mode)};\n${placement}\n${OVERLAY_SOURCE}\n})();\n`;
}
