import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SedimentBand } from "../sedimentScene/getLoadFromProgress";
import type { SedimentLane } from "../sedimentScene/getSedimentLaneFromPaint";
import type { ReactNode, SVGProps } from "react";

type Props = Omit<SVGProps<SVGPathElement>, "d" | "fill"> & {
  band: SedimentBand;
  lane: SedimentLane;
};

/** Distance between two points of a ribbon's edge. */
const EDGE_STEP = 5;

/** A closed outline that lies on the lane and is equally thick all along. */
function _getRibbonPath({
  band: { left, right, thickness },
  lane,
}: Readonly<{ band: SedimentBand; lane: SedimentLane }>): string {
  // The inner points stand still while the ribbon runs over them, so its
  // edges do not shimmer.
  const firstStep = Math.floor(left / EDGE_STEP) + 1;
  const numSteps = Math.max(0, Math.ceil(right / EDGE_STEP) - firstStep);
  const xs = [
    left,
    ...Array.from({ length: numSteps }, (_, index) => {
      return (firstStep + index) * EDGE_STEP;
    }),
    right,
  ];
  const under = xs.map((x) => {
    return `${x} ${lane(x)}`;
  });
  const over = xs.reverse().map((x) => {
    return `${x} ${lane(x) - thickness}`;
  });
  return `M${[...under, ...over].join("L")}Z`;
}

/** One stretch of sediment, bent along the lane it runs on. */
export function SedimentRibbon({
  band,
  lane,
  ...attributes
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return (
    <path {...attributes} d={_getRibbonPath({ band, lane })} fill={highlight} />
  );
}
