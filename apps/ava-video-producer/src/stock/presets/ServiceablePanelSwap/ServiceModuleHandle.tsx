import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SERVICE_PART } from "./getServiceLayoutFromInput";
import type { ServicePoint } from "./getWorkerFromSteps";
import type { ReactNode } from "react";

type Props = {
  /** The upper left corner of the part. */
  place: ServicePoint;
  /** Whether the part is out of use. */
  isQuiet: boolean;
};

const HANDLE = { reach: 8, height: 8 };

/** The handle on a part's upper edge, which fits the socket of a slot. */
export function ServiceModuleHandle({
  place: { x, y },
  isQuiet,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const { reach, height } = HANDLE;
  const left = x + SERVICE_PART.width / 2 - reach;
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${left} ${y} v${-height} h${2 * reach} v${height}`,
      }}
      profile={sketch.shape}
      stroke={isQuiet ? color.line : color.accentAlt}
      strokeWidth={strokeWidth}
    />
  );
}
