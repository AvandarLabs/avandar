import type { GadgetFrameProps } from "./GadgetFrame.types";

/**
 * The filter line is introduced with page filters. It is given the block and
 * filters of what is on screen.
 */
export function GadgetFilterLine(
  _props: Readonly<Pick<GadgetFrameProps, "block" | "scope">>,
): null {
  return null;
}
