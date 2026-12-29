import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ZONE_GRID } from "../classBreakPlaces.constants";
import { getZoneClass } from "../getZoneClass";
import { useClassBreakStroke } from "../useClassBreakStroke";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ZoneClass } from "../getZoneClass";
import type { ClassBreak } from "../useClassBreak";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  category: ZoneClass;
  classBreak: ClassBreak;
  x: number;
  y: number;
};

const GAP = 3;

/**
 * An outline in the color of the border's mark around a zone it has passed.
 * It is strongest as the zone changes and gone when the border arrives.
 */
export function ChangedZoneOutline({
  input: { zones, schemes },
  index,
  category,
  classBreak: { threshold, progress },
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const strokeWidth = useClassBreakStroke("emphasis");
  const { id, value } = zones[index];
  const [from, to] = [schemes[0].breaks[1], schemes[1].breaks[1]];
  const isChanged = category !== getZoneClass({ value, threshold: from });
  if (value === null || !isChanged || progress === 1) {
    return null;
  }
  // Halves, as the difference of two large numbers may be endless.
  const opacity = (to / 2 - threshold / 2) / (to / 2 - value / 2);
  return (
    <SteadyRect
      data-changed-zone={id}
      x={x - GAP}
      y={y - GAP}
      width={ZONE_GRID.width + 2 * GAP}
      height={ZONE_GRID.height + 2 * GAP}
      fill="none"
      stroke={highlight}
      {...{ strokeWidth, opacity }}
    />
  );
}
