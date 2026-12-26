import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { REGISTER_LEFT } from "./releaseLayout.constants";
import { DEFAULT_INPUT } from "./ReleaseRepairObligations.constants";
import { DECISION_CUE } from "./releaseScheduleHelpers";
import type { Input } from "./ReleaseRepairObligations.schema";
import type { ReleaseScene } from "./useReleaseScene";
import type { ReactNode } from "react";

type Props = Pick<ReleaseScene, "isHeld" | "followUps"> &
  Pick<Input, "labels"> & { frame: number };

/** The usual ready words, once a point is still open. */
const READY_WITH_FOLLOW_UP = "Ready to share with follow-up";
const ROOM = { y: 400, bottom: 421, width: 480, maxLines: 2 };

/**
 * Whether the page may go, right over the list of what is still owed. Ready
 * words of the author's own are never changed.
 */
export function ReleaseDispositionLabel({
  isHeld,
  followUps,
  labels,
  frame,
}: Readonly<Props>): ReactNode {
  const field = isHeld ? "held" : "ready";
  const isUsual = !isHeld && labels.ready === DEFAULT_INPUT.labels.ready;
  const text =
    isUsual && followUps.length > 0 ? READY_WITH_FOLLOW_UP : labels[field];
  const type = useRoomyType({ step: "md", rooms: [{ ...ROOM, text }] });
  return (
    <CueFadeIn frame={frame} {...DECISION_CUE}>
      <RoomyLabel
        {...ROOM}
        {...{ text, type }}
        x={REGISTER_LEFT}
        fit={{ slotId: `labels.${field}`, fieldPath: ["labels", field] }}
      />
    </CueFadeIn>
  );
}
