import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RULER } from "../classBreakPlaces.constants";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  zones: Input["zones"];
  /** The place of a value on the scale. */
  getX: (value: number) => number;
};

/** A point for each value. Equal values share a place, under each other. */
export function RulerPoints({ zones, getX }: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens().color;
  return zones.map(({ id, value }, index) => {
    const numBefore = zones
      .slice(0, index)
      .filter(propEq("value", value)).length;
    return value === null ? null : (
      <circle
        key={id}
        data-value-tick={id}
        cx={getX(value)}
        cy={RULER.y + numBefore * RULER.pointPitch}
        r={RULER.pointRadius}
        fill={text}
      />
    );
  });
}
