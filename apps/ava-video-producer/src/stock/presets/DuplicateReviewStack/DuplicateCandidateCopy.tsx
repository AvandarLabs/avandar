import { FitText } from "../../primitives/FitText/FitText";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateCandidateId } from "./DuplicateCandidateId";
import { useDuplicateCandidateSlots } from "./useDuplicateCandidateSlots";
import type { Input } from "./DuplicateReviewStack.schema";
import type { getDuplicateCardLayoutFromGroupAndFrame } from "./getDuplicateCardLayoutFromGroupAndFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  record: Input["groups"][number]["records"][number];
  recordIndex: number;
  layout: ReturnType<typeof getDuplicateCardLayoutFromGroupAndFrame>;
  accent: string;
};
/** Candidate text keeps its fixed slots while the owning card moves. */
export function DuplicateCandidateCopy(props: Readonly<Props>): ReactNode {
  const { input, groupIndex, record, recordIndex, layout, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, width, isRetained } = layout;
  const { labelSlot, valueSlot } = useDuplicateCandidateSlots({
    groupIndex,
    recordIndex,
    x,
    y,
    width,
  });
  return (
    <g>
      <FitText
        slotContext={labelSlot}
        text={record.label}
        x={x + 4}
        y={y + 18}
        width={labelSlot.width}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <LiteralDataText
        slotContext={valueSlot}
        value={record.comparisonValue}
        x={x + 3}
        y={y + 76}
      />
      {input.showRecordIds ? (
        <DuplicateCandidateId
          groupIndex={groupIndex}
          recordIndex={recordIndex}
          value={record.id}
          x={x + 12}
          y={y + 100}
          color={isRetained ? accent : tokens.color.textMuted}
        />
      ) : undefined}
    </g>
  );
}
