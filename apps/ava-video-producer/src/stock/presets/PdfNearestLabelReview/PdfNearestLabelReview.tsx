import { AssociationStatus } from "./AssociationStatus";
import { CandidateCard } from "./CandidateCard/CandidateCard";
import { getAssociationFromInput } from "./getAssociationFromInput";
import { ReviewHeadings } from "./ReviewHeadings";
import { ReviewPage } from "./ReviewPage/ReviewPage";
import { ReviewResult } from "./ReviewResult/ReviewResult";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/**
 * A figure is measured against two names on its page. The nearer one may be
 * too close to call, so only a person's choice makes a result.
 */
export function PdfNearestLabelReview({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { ratio, isAmbiguous } = getAssociationFromInput(input);
  return (
    <g
      data-association-state="true"
      data-distance-ratio={ratio}
      data-ambiguous={isAmbiguous}
    >
      <ReviewHeadings copy={input.copy} frame={frame} />
      <ReviewPage {...{ input, frame }} />
      {input.labels.map(({ id }, index) => {
        return <CandidateCard key={id} {...{ input, index, frame, accent }} />;
      })}
      <AssociationStatus {...{ input, frame }} />
      <ReviewResult {...{ input, frame, accent }} />
    </g>
  );
}
