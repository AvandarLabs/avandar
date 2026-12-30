import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { AREA_CUES } from "../areaCues.constants";
import { AREA_COMPARISON, AREA_LIST } from "../areaPlaces.constants";
import { getAreaRatios } from "../getAreaRatios";
import { RadiusLines } from "./RadiusLines";
import type { Input } from "../ProportionalSymbolArea.schema";
import type { AreaPlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

type Props = { input: Input; plan: AreaPlan; frame: number };

/**
 * The first two sites compared: their areas as a ratio, then both radiuses as
 * lines at one enlargement, and only once those are drawn their ratio.
 */
export function AreaComparison({
  input,
  plan,
  frame,
}: Readonly<Props>): ReactNode {
  const { x, width } = AREA_LIST;
  const { areaY, radiusY } = AREA_COMPARISON;
  const ratios = getAreaRatios(input.sites);
  const rooms = [
    { text: ratios.area, y: areaY },
    { text: ratios.radius, y: radiusY },
  ].map((room) => {
    return { ...room, width, maxLines: 1, bottom: room.y + 9 };
  });
  const { fontSize, drop } = useRoomyType({ step: "2xl", rooms });
  const { areaRatio, radiusLines, radiusRatio, settled } = AREA_CUES;
  return (
    <g>
      {rooms.map((room, index) => {
        const isArea = index === 0;
        return (
          <CueFadeIn
            key={isArea ? "area" : "radius"}
            frame={frame}
            cue={isArea ? areaRatio : radiusRatio}
            last={isArea ? radiusLines : settled}
            step={isArea ? "press" : "reveal"}
          >
            <LabelInRoom
              {...room}
              {...{ x, fontSize }}
              y={room.y + drop}
              fit={{
                slotId: isArea ? "legend.area-ratio" : "legend.radius-ratio",
                fieldPath: ["sites"],
              }}
            />
          </CueFadeIn>
        );
      })}
      <RadiusLines {...{ plan, frame }} />
    </g>
  );
}
