import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSedimentStrokes } from "../useSedimentStrokes";
import type { SedimentBand } from "../sedimentScene/getLoadFromProgress";
import type { SedimentLane } from "../sedimentScene/getSedimentLaneFromPaint";
import type { ReactNode } from "react";

type Props = {
  /** Which part of the load this is, as a `data-` marker on its group. */
  part: "incoming" | "retained" | "exported";
  /** The mass it stands for. */
  quantity: number;
  band: SedimentBand;
  lane: SedimentLane;
};

/** Straight pieces of each long edge, always as many so none flickers. */
const NUM_PIECES = 40;

/** A closed outline that lies on the lane and is equally thick all along. */
function _getRibbonPath({
  band: { left, right, thickness },
  lane,
}: Readonly<{ band: SedimentBand; lane: SedimentLane }>): string {
  const xs = Array.from({ length: NUM_PIECES + 1 }, (_, index) => {
    return index === NUM_PIECES
      ? right
      : left + (index / NUM_PIECES) * (right - left);
  });
  const under = xs.map((x) => {
    return `${x} ${lane(x)}`;
  });
  const over = xs.reverse().map((x) => {
    return `${x} ${lane(x) - thickness}`;
  });
  return `M${[...under, ...over].join("L")}Z`;
}

/**
 * One stretch of sediment, bent along the lane it runs on. Its area is its
 * mass, and its outline keeps a mass too small to see from vanishing.
 */
export function SedimentRibbon({
  part,
  quantity,
  band,
  lane,
}: Readonly<Props>): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  const strokes = useSedimentStrokes();
  return (
    <g {...{ [`data-${part}-ribbon`]: "physical" }} data-quantity={quantity}>
      <SteadyShape
        shape={{ kind: "path", d: _getRibbonPath({ band, lane }) }}
        profile={sketch.shape}
        fill={color.highlight}
        stroke={color.highlight}
        strokeWidth={strokes.sediment}
        strokeLinejoin="round"
      />
    </g>
  );
}
