import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BadgeNumber } from "./BadgeNumber";
import { BADGE } from "./layerPlaces.constants";
import { useNumberLayout } from "./useNumberLayout";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  x: number;
  y: number;
  accent: string;
  /** Whether the rule has picked its home by now. */
  isRinged: boolean;
  place: "map" | "list";
};

/** The heaviest ring that leaves the badges beside it free. */
const HEAVIEST_RING = 4;

/**
 * The number of a home. The same number on the map and in the list get the
 * same ring on the same frame.
 */
export function HomeBadge({
  id,
  index,
  x,
  y,
  accent,
  isRinged,
  place,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const fill = useCopyFill();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { freeLine } = useNumberLayout({ index, y });
  const outlineWidth = Math.min(useCappedStroke("hairline"), freeLine);
  const emphasis = useCappedStroke("emphasis");
  const ringWidth = Math.min(emphasis, HEAVIEST_RING, freeLine);
  const isOnMap = place === "map";
  const shape = { kind: "circle", cx: x, cy: y, r: BADGE.radius } as const;
  return (
    <g
      data-badge={`${place}-${id}`}
      data-badge-outline={isOnMap ? id : undefined}
    >
      <SteadyShape
        shape={shape}
        profile={sketch.shape}
        fill={fill}
        stroke={quiet}
        strokeWidth={outlineWidth}
      />
      {isRinged ? (
        <g {...{ [isOnMap ? "data-home-ring" : "data-home-row-ring"]: id }}>
          <SteadyShape
            shape={shape}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={ringWidth}
          />
        </g>
      ) : undefined}
      <BadgeNumber {...{ index, x, y }} slot={isOnMap ? "badge" : "ordinal"} />
    </g>
  );
}
