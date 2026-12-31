import type { GadgetFrameProps } from "./GadgetFrame.types";

/**
 * Draws nothing. It is given the block and filters of what is on screen, which
 * are what a filter line speaks about.
 */
export function GadgetFilterLine(
  _props: Readonly<Pick<GadgetFrameProps, "block" | "scope">>,
): null {
  return null;
}
