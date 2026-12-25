import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = {
  kind: Input["installations"][number]["kind"];
  index: number;
  x: number;
  y: number;
  width: number;
  isInstalled: boolean;
  color: string;
};

/** The free space between a mark and the edge of its strip. */
const INSET = 6;

/** The mark of an awning or a tree canopy, inside the strip it shades. */
export function ShadeStructure({
  kind,
  index,
  x,
  y,
  width,
  isInstalled,
  color,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  if (width <= 2 * INSET) {
    return undefined;
  }
  const [left, right] = [x + INSET, x + width - INSET];
  const middle = x + width / 2;
  const [top, center, bottom] = [y + INSET, y + 15, y + 20];
  // A canopy spreads both ways, so a narrow one is flat too.
  const bend = Math.min(14, (right - left) / 2);
  return (
    <g data-structure={index}>
      <SteadyShape
        shape={{
          kind: "path",
          d:
            kind === "awning"
              ? `M${left} ${bottom}V${top}H${right}V${bottom}M${middle} ${top}V${bottom}`
              : `M${left} ${center}Q${middle} ${center - bend} ${right} ${center}Q${middle} ${center + bend} ${left} ${center}`,
        }}
        profile={sketch.shape}
        fill={isInstalled ? color : "none"}
        fillOpacity={scales.wash(atomic.opacity["30"])}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
