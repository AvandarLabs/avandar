import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCounterPlace } from "../getCounterPlace";
import { getPartFill } from "../getPartFill";
import { getPartPlaces } from "../getPartPlaces";
import type { MaterialProps } from "./fractionMaterial.types";
import type { ReactNode } from "react";

/** A filled counter keeps this much of its rim. */
const RIM = 2;

/** Equal counters that are laid out in one row, one for each part. */
export function CounterRow({
  accent,
  fraction: { denominator, numerator },
  id,
  state: { choice, divided },
}: Readonly<MaterialProps>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useHolderLine();
  const strokeWidth = useCappedStroke("default");
  return getPartPlaces(denominator).map((part) => {
    const { index, center } = part;
    const fill = getPartFill({ choice, index, numerator });
    const { radius, x, y } = getCounterPlace({ denominator, divided, part });
    return (
      <g key={center}>
        <SteadyShape
          shape={{ kind: "circle", cx: x, cy: y, r: radius }}
          profile={sketch.shape}
          data-piece-owner={id}
          data-selected={fill > 0}
          fill={color.surface}
          {...{ stroke, strokeWidth }}
        />
        {fill > 0 ? (
          <circle
            data-part-fill={id}
            cx={x}
            cy={y}
            r={(radius - RIM) * fill}
            fill={accent}
          />
        ) : undefined}
      </g>
    );
  });
}
