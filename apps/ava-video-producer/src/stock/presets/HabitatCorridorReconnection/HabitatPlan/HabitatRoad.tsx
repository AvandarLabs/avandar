import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";

type Props = {
  ground: string;
  label: string;
  /** How far the deck has risen over the road. */
  raised: number;
  type: HabitatType;
};

const { patch, road, strip } = HABITAT_PLACES;
const LABEL = { x: road.x, y: 400, width: 240, maxLines: 5, bottom: 430 };
const MIDDLE = `M${road.x + road.width / 2} ${road.y} v${road.height}`;
/** How high the deck stands over the ground when it is up. */
const RISE = 50;
/** The air covers the outline of the road as well. */
const OVERLAP = 3;

/** The road, which the deck leaves in place and free from side to side. */
export function HabitatRoad({
  ground,
  label,
  raised,
  type,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const holder = useHolderLine();
  const strokeWidth = useCappedStroke("hairline");
  const halfGap = strip.halfWidth + strip.air;
  return (
    <>
      <g data-road>
        <rect {...road} fill={color.line} />
        <SteadyRect {...{ ...road, strokeWidth }} fill="none" stroke={holder} />
        <SteadyShape
          shape={{ kind: "path", d: MIDDLE }}
          profile={sketch.shape}
          {...{ strokeWidth }}
          stroke={holder}
          strokeDasharray={atomic.dash.long.join(" ")}
        />
      </g>
      {raised > 0 ? (
        <rect
          data-road-gap
          x={road.x - OVERLAP}
          y={patch.y - RISE * raised - halfGap}
          width={road.width + 2 * OVERLAP}
          height={2 * halfGap}
          fill={ground}
        />
      ) : undefined}
      <RoomyLabel
        {...LABEL}
        text={label}
        type={type.label}
        fit={{ slotId: "copy.barrier", fieldPath: ["copy", "barrier"] }}
      />
    </>
  );
}
