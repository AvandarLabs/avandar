import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CandidateLiteral } from "./CandidateLiteral";
import type { Input } from "./DuplicateReviewStack.schema";
import type { getDuplicateCardLayoutFromGroupAndFrame } from "./getDuplicateCardLayoutFromGroupAndFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  record: Input["groups"][number]["records"][number];
  layout: ReturnType<typeof getDuplicateCardLayoutFromGroupAndFrame>;
  accent: string;
  groupIndex: number;
  index: number;
  radius: number;
};

function _getCandidateCard(
  left: number,
  top: number,
  width: number,
  height: number,
  radius: number,
) {
  return {
    left,
    top,
    width,
    height,
    radius,
    stroke: 0.5,
  };
}

function _getCandidateLabelFit({
  groupIndex,
  index,
  card,
  roughness,
}: Readonly<{
  groupIndex: number;
  index: number;
  card: ReturnType<typeof _getCandidateCard>;
  roughness: number;
}>) {
  return {
    slotId: `groups.${groupIndex}.records.${index}.label`,
    fieldPath: ["groups", groupIndex, "records", index, "label"],
    container: card,
    unsupportedGeometry: roughness ? ("rough-box" as const) : undefined,
  };
}
/** Candidate text keeps its fixed slots while the owning card moves. */
export function DuplicateCandidateCopy(props: Readonly<Props>): ReactNode {
  const { input, record, layout, accent, groupIndex, index, radius } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, width, isRetained } = layout;
  const card = _getCandidateCard(x, y, width, layout.height, radius);
  return (
    <g>
      <FitText
        fit={_getCandidateLabelFit({
          groupIndex,
          index,
          card,
          roughness: tokens.sketch.box.roughness,
        })}
        text={record.label}
        x={x + 4}
        y={y + 18}
        width={width - 8}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <CandidateLiteral
        slotId={`groups.${groupIndex}.records.${index}.comparisonValue`}
        fieldPath={["groups", groupIndex, "records", index, "comparisonValue"]}
        container={card}
        value={record.comparisonValue}
        x={x + 3}
        y={y + 76}
      />
      {input.showRecordIds ? (
        <CandidateLiteral
          slotId={`groups.${groupIndex}.records.${index}.id`}
          fieldPath={["groups", groupIndex, "records", index, "id"]}
          container={card}
          value={record.id}
          x={x + 12}
          y={y + 100}
          color={isRetained ? accent : tokens.color.textMuted}
        />
      ) : undefined}
    </g>
  );
}
