import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { BoundaryCard } from "../BoundaryCard";
import { BOUNDARY_CUES } from "../boundaryCues.constants";
import { WaitingPlace } from "./WaitingPlace";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { getRequestPositionFromInputAndFrame } from "../getRequestPositionFromInputAndFrame";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  request: Input["request"];
  position: ReturnType<typeof getRequestPositionFromInputAndFrame>;
  accent: string;
  type: RoomyType;
};

/** The request, still open wherever it is, and the place where it may wait. */
export function BoundaryRequest({
  frame,
  request: { label, placement },
  position: { hand: _hand, ...box },
  accent,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {placement === "defer" ? (
        <WaitingPlace frame={frame} cardWidth={box.width} />
      ) : null}
      <CueFadeIn
        frame={frame}
        cue={BOUNDARY_CUES.request}
        last={BOUNDARY_CUES.asked}
        step="press"
        data-request={placement}
        data-request-outstanding="true"
      >
        <BoundaryCard
          {...{ box, type }}
          text={label}
          fieldPath={["request", "label"]}
          stroke={accent}
          mark={{ "data-request-body": "true" }}
        />
      </CueFadeIn>
    </>
  );
}
