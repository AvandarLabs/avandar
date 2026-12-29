import { type Box, PANEL } from "../reviewLayout.constants";
import { RESULT_WIDTH } from "../useNameType";

/** The names of the rows. */
export const NAMES: Pick<Box, "x" | "width"> = { x: PANEL.x + 14, width: 164 };
/** The values beside them. */
export const VALUES: Pick<Box, "x" | "width"> = {
  x: PANEL.x + 184,
  width: RESULT_WIDTH,
};

/** The height the words of a row are centered on. */
export function getRowCenter(index: number): number {
  return PANEL.y + (PANEL.height / 3) * (index + 0.5);
}
