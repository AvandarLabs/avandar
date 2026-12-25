import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSidedX, STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { CapacityLabel } from "./CapacityLabel";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof CapacityLabel> & { quietColor: string };

const { basin, ruleStart } = STORMWATER_PLACES;

/**
 * How much the basin can hold: one dashed rule at the height of the crest,
 * with its name and its amount at the end that points into the bank.
 */
export function CapacityRule({
  quietColor,
  ...label
}: Readonly<Props>): ReactNode {
  const { dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { crestY, input } = label;
  const [start, end] = [ruleStart, basin.right].map((x) => {
    return getSidedX({ x, side: input.overflowSide });
  });
  return (
    <>
      <g data-lip="capacity">
        <SteadyShape
          shape={{ kind: "path", d: `M${start} ${crestY} H${end}` }}
          profile={sketch.shape}
          stroke={quietColor}
          strokeWidth={useCappedStroke("hairline")}
          strokeDasharray={dash.pending.join(" ")}
        />
      </g>
      <CapacityLabel {...label} />
    </>
  );
}
