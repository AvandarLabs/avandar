import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import {
  WORK_SLAB,
  WORK_SLAB_BRACKET_TOP_Y,
} from "./WorkSlabGeometry.constants";
import type { ReactNode } from "react";

/** The title stands over the bracket and is as wide as the slab at most. */
const TITLE = {
  x: WORK_SLAB.x + WORK_SLAB.width / 2,
  y: 160,
  bottom: 196,
  width: WORK_SLAB.width - 2 * WORK_SLAB.titleSideInset,
  fontSize: 20,
  maxLines: 2,
  anchor: "middle",
} as const;
const BOUNDS = {
  x: WORK_SLAB.x + WORK_SLAB.halfStroke,
  y: 0,
  width: WORK_SLAB.width - 2 * WORK_SLAB.halfStroke,
  // The bracket uses the default one-unit stroke.
  height: WORK_SLAB_BRACKET_TOP_Y - 0.5,
};

/** The name of the whole, over the slab from the first frame to the last. */
export function WorkParentTitle({
  text,
}: Readonly<{ text: string }>): ReactNode {
  return (
    <LabelInRoom
      fit={{
        slotId: "parentLabel",
        fieldPath: ["parentLabel"],
        bounds: BOUNDS,
      }}
      text={text}
      {...TITLE}
    />
  );
}
