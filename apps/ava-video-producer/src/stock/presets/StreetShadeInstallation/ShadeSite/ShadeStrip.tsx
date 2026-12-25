import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getStripFromInput } from "../getShadeAmountsFromInput";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { INSTALLATION_CATEGORIES } from "../installationColors";
import { ShadeStructure } from "./ShadeStructure";
import { useStripGrowth } from "./useStripGrowth";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; y: number };

const { height } = SHADE_PLACES.bar;
/** A strip narrower than this has no room for an outline. */
const NARROWEST_OUTLINE = 4;

/** The shade of one installation, growing inside its share of the bar. */
export function ShadeStrip({
  input,
  index,
  frame,
  y,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, dash } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useCappedStroke("hairline");
  const strip = getStripFromInput({ input, index });
  const width = strip.width * useStripGrowth({ frame, index });
  const ink = color.categorical[INSTALLATION_CATEGORIES[index]];
  const { id, kind } = input.installations[index];
  const isInstalled = input.decision.stage === "installed";
  const isThin = strip.width < NARROWEST_OUTLINE;
  const wash = scales.wash(atomic.opacity[isInstalled ? "34" : "6"]);
  return (
    <g data-installation-id={id} data-strip={index}>
      <rect
        data-footprint={index}
        {...{ x: strip.x, y, width, height }}
        fill={ink}
        fillOpacity={isThin ? 1 : wash}
      />
      {width > line && !isThin ? (
        <SteadyRect
          x={strip.x + line / 2}
          y={y + line / 2}
          width={width - line}
          height={height - line}
          fill="none"
          stroke={ink}
          strokeWidth={line}
          strokeDasharray={isInstalled ? undefined : dash.planned.join(" ")}
        />
      ) : undefined}
      <ShadeStructure
        {...{ kind, index, x: strip.x, y, width, isInstalled, color: ink }}
      />
    </g>
  );
}
