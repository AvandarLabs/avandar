import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { isOpenFollowUp } from "../getVisibleReleaseIssueRowsFromInput";
import { IssueMark } from "../IssueMark/IssueMark";
import { useIssueColor } from "../IssueMark/useIssueColor";
import { MARK_TO_BASELINE, type PageWords } from "../usePageLayout";
import { PageText } from "./PageText";
import type { NumberedIssue } from "../getVisibleReleaseIssueRowsFromInput";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "issueMarks"> & {
  row: NumberedIssue;
  words: PageWords;
  artifactX: number;
  /** How large the mark of an open follow-up is. */
  markScale: number;
  accent: string;
};

/** From the left side of the page to the check of a resolved point. */
const CHECK_X = 268;

/** A point on the page: its mark, its name, and a check if it is resolved. */
export function AttachedReleaseIssue({
  row: { issue, ordinal },
  words,
  artifactX,
  markScale,
  issueMarks,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const color = useIssueColor({ issue, accent, on: "surface" });
  const y = words.baseline - MARK_TO_BASELINE;
  return (
    <g data-attached-issue={issue.id}>
      <PageText {...{ words, artifactX }} />
      {issue.state === "resolved" ? (
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${artifactX + CHECK_X} ${y} l5 5 l9 -11`,
          }}
          profile={sketch.shape}
          data-resolved-mark={issue.id}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
        />
      ) : undefined}
      <IssueMark
        place="artifact"
        x={artifactX}
        scale={isOpenFollowUp(issue) ? markScale : 1}
        {...{ issue, ordinal, issueMarks, y, accent }}
      />
    </g>
  );
}
