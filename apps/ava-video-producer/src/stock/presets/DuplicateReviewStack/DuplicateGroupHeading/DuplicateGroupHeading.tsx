import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateDecisionLabels } from "../DuplicateDecisionLabels";
import { CandidateGroupBracket } from "./CandidateGroupBracket";
import { DuplicateGroupHeadingComparisonRuler } from "./DuplicateGroupHeadingComparisonRuler";
import type { Input } from "../DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  group: Input["groups"][number];
  x: number;
  y: number;
  isPair: boolean;
  progress: number;
  accent: string;
};

/** Comparison rulers and headings track the actual candidate group frame. */
export function DuplicateGroupHeading(props: Readonly<Props>): ReactNode {
  const { frame, input, group, x, y, isPair, progress, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const groupIndex = input.groups.indexOf(group);
  return (
    <g>
      <CandidateGroupBracket
        groupIndex={groupIndex}
        group={group}
        x={x}
        y={y}
        isPair={isPair}
        progress={progress}
        tokens={tokens}
      />
      <DuplicateDecisionLabels
        groupIndex={groupIndex}
        frame={frame}
        labels={input.labels}
        isResolved={group.retainedId !== null}
        x={x}
        y={y}
        isPair={isPair}
        progress={progress}
      />
      <DuplicateGroupHeadingComparisonRuler
        frame={frame}
        group={group}
        x={x}
        y={y}
        isPair={isPair}
        progress={progress}
        accent={accent}
        tokens={tokens}
        motion={motion}
      />
    </g>
  );
}
