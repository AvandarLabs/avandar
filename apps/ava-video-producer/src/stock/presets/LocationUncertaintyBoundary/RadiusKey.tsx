import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP } from "./getMapPointFromPosition";
import { LOCATION_CUES } from "./locationCues";
import { RadiusLine } from "./RadiusLine";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  location: Input["locations"][number];
  index: number;
  frame: number;
  progress: number;
  accent: string;
};

const LINE = { x: 322, y: 73 } as const;

/**
 * The radius of the explained circle beside its number: the same line as on
 * the map, as long on every frame.
 */
export function RadiusKey(props: Readonly<Props>): ReactNode {
  const { location, index, frame, progress, accent } = props;
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const room = {
    text: String(location.radius),
    width: 84,
    maxLines: 3,
    y: 78,
    bottom: 119,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  const length = location.radius * MAP.unit * progress;
  return length === 0 ? undefined : (
    <CueFadeIn
      frame={frame}
      cue={LOCATION_CUES.circlesGrow}
      last={LOCATION_CUES.circlesWhole}
      step="reveal"
      data-radius-key={length}
    >
      <RadiusLine {...LINE} length={length} color={color.text} />
      <circle cx={LINE.x} cy={LINE.y} r={3} fill={accent} />
      <RoomyLabel
        {...room}
        x={386}
        type={type}
        fit={{
          slotId: `locations.${index}.radius`,
          fieldPath: ["locations", index, "radius"],
        }}
      />
    </CueFadeIn>
  );
}
