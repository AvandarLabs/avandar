import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../primitives/RoomyLabel/usePaintedWidth";
import { NETWORK_CUES } from "./networkCues.constants";
import { STOP_ROWS } from "./networkPlaces.constants";
import { StopSign } from "./StopSign";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { NetworkStop } from "./getNetworkStateFromInput";
import type { StopRowRooms } from "./getStopRowRooms";
import type { ReactNode } from "react";

type Props = {
  stop: NetworkStop;
  index: number;
  rooms: StopRowRooms;
  type: RoomyType;
  hasTime: boolean;
  frame: number;
  accent: string;
};

const { markX, numberX, nameX, timeRight } = STOP_ROWS;

/** One stop with its sign, its number, its name, and the time to it. */
export function StopRow({
  stop: { id, isReached, isStart },
  index,
  rooms: { number, name, time },
  type,
  hasTime,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const timeX = timeRight - usePaintedWidth({ rooms: [time], type });
  const slot = `nodes.${index}`;
  const fieldPath = ["nodes", index];
  return (
    <g>
      <RoomyLabel
        {...{ ...number, type, x: numberX }}
        fit={{ slotId: `${slot}.index`, fieldPath }}
      />
      <RoomyLabel
        {...{ ...name, type, x: nameX }}
        fit={{ slotId: `${slot}.label`, fieldPath: [...fieldPath, "label"] }}
      />
      <CueFadeIn
        frame={frame}
        cue={NETWORK_CUES.network}
        last={NETWORK_CUES.networkWhole}
        step="reveal"
      >
        <g data-row-reached={isReached}>
          <StopSign
            {...{ isReached, isStart, accent, x: markX, y: number.y - 5 }}
          />
        </g>
        {hasTime ? (
          <g data-cost-label={id}>
            <RoomyLabel
              {...{ ...time, type, x: timeX }}
              fit={{ slotId: `${slot}.cost`, fieldPath }}
            />
          </g>
        ) : undefined}
      </CueFadeIn>
    </g>
  );
}
