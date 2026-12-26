import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOUNDARY_CUES } from "../boundaryCues.constants";
import { GROUP, MOST_LINES, PLAN } from "../boundaryLayout.constants";
import { getProtectedGroups } from "../getProtectedGroups";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ProtectedLabelPlace } from "../getProtectedLabelPlace";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  type: RoomyType;
  place: ProtectedLabelPlace;
};

/** From the ends of a line to its blocks, and how far they come down. */
const ENDS = { inset: 3, drop: 4 };

/** A line over each group of protected blocks, and what they are. */
export function ProtectedGroups({
  frame,
  input,
  accent,
  type: { fontSize },
  place: { x, y, column, bottom },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const lineY = PLAN.y - GROUP.line;
  const endY = lineY + ENDS.drop;
  return (
    <CueFadeIn
      frame={frame}
      cue={BOUNDARY_CUES.plan}
      last={BOUNDARY_CUES.planned}
      step="reveal"
    >
      {getProtectedGroups(input).map(({ id, left, right }) => {
        const [start, end] = [left + ENDS.inset, right - ENDS.inset];
        return (
          <g key={id} data-protected-group={id}>
            <SteadyShape
              shape={{
                kind: "path",
                d: `M${start} ${endY} V${lineY} H${end} V${endY}`,
              }}
              profile={sketch.shape}
              stroke={accent}
              strokeWidth={strokeWidth}
            />
          </g>
        );
      })}
      <LabelInRoom
        {...{ x, y, bottom, fontSize }}
        text={input.labels.protected}
        width={column}
        maxLines={MOST_LINES}
        fit={{ slotId: "labels.protected", fieldPath: ["labels", "protected"] }}
      />
    </CueFadeIn>
  );
}
