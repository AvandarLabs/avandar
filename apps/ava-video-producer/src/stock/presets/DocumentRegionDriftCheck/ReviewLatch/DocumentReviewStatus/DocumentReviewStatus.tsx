import { LabelSlots } from "../../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DocumentRegionFitBounds } from "../../DocumentRegionFitBounds";
import type { Input } from "../../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; matched: boolean; closure: number };
/** Displays the matched or review state as the latch closes. */
export function DocumentReviewStatus({
  input,
  matched,
  closure,
}: Readonly<Props>): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const statusField = matched ? "matched" : "review";
  const bounds = DocumentRegionFitBounds.getFooterBounds({ input, stroke });
  return (
    <>
      <g opacity={closure}>
        <LabelSlots
          labels={[[input.labels[statusField], 52, 500, 856, 18, 2]]}
          fits={[
            {
              slotId: `labels.${statusField}`,
              fieldPath: ["labels", statusField],
              bounds,
            },
          ]}
        />
      </g>
    </>
  );
}
