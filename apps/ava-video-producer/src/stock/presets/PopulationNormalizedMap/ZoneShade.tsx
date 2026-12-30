import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPopulationRateFromCounts } from "./getPopulationRateFromCounts";
import { getZoneShadeFromFraction } from "./getZoneShadeFromFraction";
import type { MapMeasure } from "./getMeasureFromFrame";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = {
  zone: Input["zones"][number];
  input: Input;
  measure: MapMeasure;
  accent: string;
  /** The outline of the zone. */
  d: string;
};

/** The color of a zone: how much of its measure's scale it reaches. */
export function ZoneShade({
  zone,
  input: { colorDomains, rateBase },
  measure,
  accent,
  d,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const fraction =
    measure.id === "count"
      ? zone.records / colorDomains.countMaximum
      : getPopulationRateFromCounts({ ...zone, rateBase }) /
        colorDomains.normalizedMaximum;
  return (
    <g opacity={measure.opacity}>
      <g data-zone-shade={zone.id}>
        <SketchedShape
          shape={{ kind: "path", d }}
          profile={sketch.shape}
          fill={accent}
          fillOpacity={scales.wash(getZoneShadeFromFraction(fraction))}
        />
      </g>
    </g>
  );
}
