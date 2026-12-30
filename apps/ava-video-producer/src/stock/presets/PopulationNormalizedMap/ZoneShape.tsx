import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPopulationRateFromCounts } from "./getPopulationRateFromCounts";
import { ZoneShade } from "./ZoneShade";
import type { MapMeasure } from "./getMeasureFromFrame";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = {
  zone: Input["zones"][number];
  input: Input;
  measure: MapMeasure | undefined;
  accent: string;
  outlineWidth: number;
};

/** One zone in its place: an outline that stays, and the measure's color. */
export function ZoneShape({
  zone,
  input,
  measure,
  accent,
  outlineWidth,
}: Readonly<Props>): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  const ink = useCardInk("surface") ?? color.textMuted;
  const points = zone.polygon.map(([x, y]) => {
    return `${55 + x * 5},${180 + y * 2.5}`;
  });
  const d = `M${points.join(" ")} Z`;
  return (
    <g
      data-zone={zone.id}
      data-records={zone.records}
      data-population={zone.population}
      data-rate={getPopulationRateFromCounts({
        ...zone,
        rateBase: input.rateBase,
      })}
    >
      {measure ? (
        <ZoneShade {...{ zone, input, measure, accent, d }} />
      ) : undefined}
      <g data-zone-outline={zone.id}>
        <SteadyShape
          shape={{ kind: "path", d }}
          profile={sketch.shape}
          stroke={ink}
          strokeWidth={outlineWidth}
        />
      </g>
    </g>
  );
}
