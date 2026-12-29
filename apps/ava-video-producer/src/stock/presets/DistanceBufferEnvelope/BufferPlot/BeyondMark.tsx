import { MARK_REACH, type StagePoint } from "../bufferLayout.constants";
import { SmallMark } from "../SmallMark";
import type { ReactNode } from "react";

type Props = {
  point: StagePoint;
  fill: string;
  stroke: string;
  /** Half its width. */
  reach?: number;
};

/** The empty square of a location beyond the radius. */
export function BeyondMark({
  point: { x, y },
  fill,
  stroke,
  reach = MARK_REACH,
}: Readonly<Props>): ReactNode {
  return (
    <SmallMark
      shape={{
        kind: "rect",
        x: x - reach,
        y: y - reach,
        width: 2 * reach,
        height: 2 * reach,
      }}
      {...{ fill, stroke }}
    />
  );
}
