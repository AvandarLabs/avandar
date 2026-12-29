import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { ordinalMessage } from "./DocumentRegionDriftCheck.controls";
import { SETTLED_CUE } from "./driftCues.constants";
import { HeadingAbove } from "./HeadingAbove";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

/** The room beside the current page, down to its bottom. */
const ROOM = { x: 820, width: 132, y: 300, bottom: 380, maxLines: 5 };

/** The number a detector gave the table, which answers neither question. */
export function DetectorNumber({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  return input.showDetectorOrdinal ? (
    <CueFadeIn frame={frame} {...SETTLED_CUE}>
      <HeadingAbove
        {...ROOM}
        step="3xs"
        text={`${ordinalMessage.message}: ${input.current.detectorOrdinal}`}
        fit={{
          slotId: "current.detectorOrdinal",
          fieldPath: ["current", "detectorOrdinal"],
        }}
      />
    </CueFadeIn>
  ) : null;
}
