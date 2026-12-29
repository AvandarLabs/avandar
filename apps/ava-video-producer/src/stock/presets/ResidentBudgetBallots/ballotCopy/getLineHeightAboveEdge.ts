import { LETTER_REACH } from "./ballotCopy.constants";
import { getLineHeightInRoom } from "./getLineHeightInRoom";
import { getNumTextLines } from "./getNumTextLines";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

type GetLineHeightAboveEdgeOptions = {
  text: string;
  role: ResolvedTypeStyle;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  /** First baseline. */
  y: number;
  /** The lowest a letter may reach. */
  bottom: number;
};

/** Line height of a text that hangs from its first line, above an edge. */
export function getLineHeightAboveEdge({
  y,
  bottom,
  ...column
}: Readonly<GetLineHeightAboveEdgeOptions>): number {
  const { role, fontSize } = column;
  return getLineHeightInRoom({
    lineHeight: role.lineHeight,
    gaps: (getNumTextLines(column) - 1) * fontSize,
    room: bottom - LETTER_REACH.below * fontSize - y,
  });
}
