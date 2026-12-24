import { readFileSync } from "node:fs";

/** The modes a video can be recorded in. `showcase` is the default. */
export const MODES = ["showcase", "bug", "pr"];

/**
 * The overlay's classic-script parts, in load order. Later parts call
 * functions the earlier ones declare, and api.js runs the overlay last.
 */
const OVERLAY_PARTS = [
  "layer.js",
  "top-layer.js",
  "captions.js",
  "annotations.js",
  "zoom-copy.js",
  "zoom.js",
  "cursor.js",
  "api.js",
];

const PLACEMENT_SOURCE = readFileSync(
  new URL("./placement.mjs", import.meta.url),
  "utf8",
);
const OVERLAY_SOURCE = OVERLAY_PARTS.map((part) => {
  return readFileSync(new URL(`../overlay/${part}`, import.meta.url), "utf8");
}).join("\n");

/**
 * Builds the init script injected into every recorded page, which draws the
 * captions, cursor, click effects and annotations for `mode`.
 */
export function buildOverlayScript(mode) {
  if (!MODES.includes(mode)) {
    throw new Error(`Unknown mode "${mode}". Use one of: ${MODES.join(", ")}.`);
  }
  const placement = PLACEMENT_SOURCE.replace(/^export /gm, "");
  return [
    "(() => {",
    "if (window.top !== window.self) {",
    "  return;",
    "}",
    `const VIDEO_CAPTURE_MODE = ${JSON.stringify(mode)};`,
    placement,
    OVERLAY_SOURCE,
    "})();",
    "",
  ].join("\n");
}
