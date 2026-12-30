import { prop } from "@avandar/utils";
import { Motion } from "../../../../motion";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_CUES } from "../carbonCues.constants";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { getCarbonAmountsFromInput } from "../getCarbonAmountsFromInput";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number };

const { account, rows } = CARBON_PLACES;

/**
 * The line under an operation. All of them share one scale with the stored
 * amount they are taken from, and the largest is as thick as a row has room.
 */
export function EmissionRibbon({
  input,
  index,
  frame,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const { id, tonnesCO2e } = input.operatingEmissions[index];
  const progress = getSteadyProgress({
    frame,
    from: CARBON_CUES.filled + 0.75,
    to: CARBON_CUES.rows,
    easing,
  });
  const largest = Math.max(
    getCarbonAmountsFromInput(input).retained,
    ...input.operatingEmissions.map(prop("tonnesCO2e")),
  );
  const y = rows.y + index * rows.step + rows.ribbon;
  const right = Motion.mix({
    t: progress,
    from: account.x,
    to: account.x + account.width,
  });
  return progress > 0 ? (
    <g data-operation-ribbon={id} data-tonnes={tonnesCO2e}>
      <SteadyShape
        shape={{ kind: "path", d: `M${account.x} ${y} H${right}` }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeWidth={
          tonnesCO2e === 0 ? 0 : rows.thickest * (tonnesCO2e / largest)
        }
      />
    </g>
  ) : undefined;
}
