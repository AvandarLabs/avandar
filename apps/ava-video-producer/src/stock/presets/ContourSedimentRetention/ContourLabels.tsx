import { HILL_COPY } from "./ContourLabel/contourCopy.constants";
import { ContourLabel } from "./ContourLabel/ContourLabel";
import { HillNames } from "./HillNames";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** Whether the treatment stands in the slope. */
  isInstalled: boolean;
};

/**
 * Names around the hill, all outside the sediment's way. The treatment's
 * caption says it is installed, so it waits until it is.
 */
export function ContourLabels({
  input: { boundary, decision, intervention, copy },
  isInstalled,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <HillNames boundary={boundary} decision={decision} />
      <ContourLabel
        slotId="copy.boundary"
        text={copy.boundary}
        place={HILL_COPY.exit}
      />
      {isInstalled ? (
        <ContourLabel
          slotId="intervention.label"
          text={intervention.label}
          place={HILL_COPY.intervention}
        />
      ) : undefined}
    </g>
  );
}
