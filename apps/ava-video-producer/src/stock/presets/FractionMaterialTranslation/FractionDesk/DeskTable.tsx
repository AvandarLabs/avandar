import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import type { ReactNode } from "react";

type Props = { id: string };

const { halfWidth, top, legX, foot } = FRACTION_PLACES.desk;
const TABLE = [
  `M${-halfWidth} ${top} H${halfWidth}`,
  `M${-legX} ${top} V${foot}`,
  `M${legX} ${top} V${foot}`,
].join(" ");

/** The desk under a material. Desks side by side make one long table. */
export function DeskTable({ id }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-desk={id}>
      <SteadyShape
        shape={{ kind: "path", d: TABLE }}
        profile={sketch.shape}
        stroke={useHolderLine()}
        strokeWidth={useCappedStroke("default")}
      />
    </g>
  );
}
