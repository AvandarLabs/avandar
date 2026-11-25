import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AssociationStatus } from "./AssociationStatus";
import { getAssociationFromInput } from "./getAssociationFromInput";
import { getPdfNearestLabelReviewTextSlots } from "./getPdfNearestLabelReviewTextSlots/getPdfNearestLabelReviewTextSlots";
import { ReviewedExtraction } from "./ReviewedExtraction";
import { ReviewLabelRail } from "./ReviewLabelRail/ReviewLabelRail";
import { ReviewSourcePage } from "./ReviewSourcePage";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";
/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
/** Spatial evidence remains ambiguous until an explicit authored review. */
export function PdfNearestLabelReview({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const association = getAssociationFromInput(input);
  const slots = getPdfNearestLabelReviewTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g
        data-association-state="true"
        data-distance-ratio={association.ratio}
        data-ambiguous={association.isAmbiguous}
      >
        <CheckedLabels
          slots={slots}
          ids={["copy.context", "copy.source", "copy.result"]}
        />
        <ReviewSourcePage input={input} frame={frame} accent={accent} />
        {input.labels.map((label, index) => {
          return (
            <ReviewLabelRail
              key={label.id}
              input={input}
              index={index}
              frame={frame}
              distance={association.distances[index]}
            />
          );
        })}
        {frame >= 96 ? (
          <ReviewedExtraction input={input} frame={frame} accent={accent} />
        ) : undefined}
        <AssociationStatus input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
