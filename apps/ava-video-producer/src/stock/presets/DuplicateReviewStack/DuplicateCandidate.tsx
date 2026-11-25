import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateCandidateCopy } from "./DuplicateCandidateCopy";
import { DuplicateCandidateRole } from "./DuplicateCandidateRole/DuplicateCandidateRole";
import { DuplicateCandidateSurface } from "./DuplicateCandidateSurface/DuplicateCandidateSurface";
import { getDuplicateCardLayoutFromGroupAndFrame } from "./getDuplicateCardLayoutFromGroupAndFrame";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  group: Input["groups"][number];
  groupIndex: number;
  record: Input["groups"][number]["records"][number];
  index: number;
  accent: string;
};

/** The type of `CARD_CORNER` used by DuplicateCandidate. */
export type DuplicateCandidateCardCornerValue = typeof CARD_CORNER;

/** A candidate card's corner before the corner style scales it. */
const CARD_CORNER = 5;

/**
 * Candidate content stays intact behind the retained face, with exposed IDs.
 */
export function DuplicateCandidate(props: Readonly<Props>): ReactNode {
  const { frame, input, group, groupIndex, record, index, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const layout = getDuplicateCardLayoutFromGroupAndFrame({ ...props, motion });
  return (
    <g>
      <DuplicateCandidateSurface
        record={record}
        group={group}
        isRetained={layout.isRetained}
        isFolded={layout.isFolded}
        x={layout.x}
        y={layout.y}
        width={layout.width}
        height={layout.height}
        scales={scales}
        cardCorner={CARD_CORNER}
        tokens={tokens}
        accent={accent}
      />
      <DuplicateCandidateCopy
        input={input}
        groupIndex={groupIndex}
        record={record}
        recordIndex={index}
        layout={layout}
        accent={accent}
      />
      <DuplicateCandidateRole
        frame={frame}
        input={input}
        group={group}
        groupIndex={groupIndex}
        recordIndex={index}
        layout={layout}
        accent={accent}
      />
    </g>
  );
}
