import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { getLiquidPathFromRoom } from "./getLiquidPathFromRoom";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = {
  view: Input["view"];
  accent: string;
  /** How much of the room inside is full, from 0 to 1. */
  level: number;
};

const { boundary, ground, vessel } = CARBON_PLACES;
/** The wall, from its outline to the room inside. */
const WALL = 4;
const ROOM = {
  x: vessel.x + WALL,
  y: vessel.y + WALL,
  width: vessel.width - 2 * WALL,
  height: vessel.height - 2 * WALL,
};
const CORNER = 22;
const LEGS = [vessel.x + 40, vessel.x + vessel.width - 40];

/** The ground over a buried vessel, or the legs and ground of another one. */
function _getSetting(view: Input["view"]): string {
  return view === "cutaway"
    ? `M${boundary.left + 8} ${ground.buried} H${ground.right}`
    : [
        ...LEGS.map((x) => {
          return `M${x} ${vessel.y + vessel.height} V${ground.standing}`;
        }),
        `M${ground.left} ${ground.standing} H${ground.right}`,
      ].join(" ");
}

/** The vessel, filled to the share of the batch that is stored in it. */
export function CarbonStorageVessel({
  view,
  accent,
  level,
}: Readonly<Props>): ReactNode {
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: _getSetting(view) }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={useCappedStroke("default")}
      />
      <SteadyRect
        data-storage-vessel={view}
        {...vessel}
        rx={scales.corner(CORNER)}
        fill={color.surface}
        stroke={accent}
        strokeWidth={useCappedStroke("default")}
      />
      <g data-vessel-room={ROOM.height}>
        {level > 0 ? (
          <path
            data-vessel-fill
            d={getLiquidPathFromRoom({
              room: ROOM,
              radius: Math.max(0, scales.corner(CORNER) - WALL),
              share: level,
            })}
            fill={accent}
            fillOpacity={alpha.dimmed}
          />
        ) : undefined}
      </g>
    </>
  );
}
