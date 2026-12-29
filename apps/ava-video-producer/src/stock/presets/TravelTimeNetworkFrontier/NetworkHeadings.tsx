import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { NETWORK_CUES } from "./networkCues.constants";
import type { Input } from "./TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "modeLabel" | "budgetMinutes"> & { frame: number };

/** How one travels, and the time there is for it. */
export function NetworkHeadings({
  modeLabel,
  budgetMinutes,
  frame,
}: Readonly<Props>): ReactNode {
  const mode = { text: modeLabel, width: 880, maxLines: 2, y: 38, bottom: 72 };
  const budget = {
    text: `≤ ${budgetMinutes} minutes`,
    width: 380,
    maxLines: 1,
    y: 104,
    bottom: 126,
  };
  const type = useRoomyType({ step: "2xl", rooms: [mode, budget] });
  return (
    <>
      <RoomyLabel
        {...{ ...mode, type, x: 40 }}
        fit={{ slotId: "modeLabel", fieldPath: ["modeLabel"] }}
      />
      <CueFadeIn
        frame={frame}
        cue={NETWORK_CUES.network}
        last={NETWORK_CUES.networkWhole}
        step="reveal"
      >
        <RoomyLabel
          {...{ ...budget, type, x: 540 }}
          fit={{ slotId: "budgetMinutes", fieldPath: ["budgetMinutes"] }}
        />
      </CueFadeIn>
    </>
  );
}
