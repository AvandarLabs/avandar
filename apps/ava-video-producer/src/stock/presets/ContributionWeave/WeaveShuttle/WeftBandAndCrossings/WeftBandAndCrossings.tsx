import { FitText } from "../../../../primitives/FitText/FitText";
import { ShuttleClippedBand } from "./ShuttleClippedBand";
import type { WeftBandProps } from "./WeftBandAndCrossings.types";
import type { ReactNode } from "react";

/** Paints the band, crossings and labels for WeaveShuttle. */
export function WeftBandAndCrossings(
  options: Readonly<WeftBandProps>,
): ReactNode {
  const { contributor, input } = options;
  return (
    <>
      <ShuttleClippedBand {...options} />
      {input.showContributorEnds ? (
        <rect data-contributor-end={contributor.id} {...options.end} />
      ) : undefined}
      {input.showLabels ? (
        <FitText
          {...options.label}
          fit={{
            slotId: `weft.${options.crossingProps.row}.label`,
            fieldPath: ["weft", options.crossingProps.row, "label"],
          }}
        />
      ) : undefined}
    </>
  );
}
