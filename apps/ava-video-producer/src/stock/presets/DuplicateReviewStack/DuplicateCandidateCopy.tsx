import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CandidateLiteral } from "./CandidateLiteral";
import { VALUE_ROW, type DuplicateCard } from "./getDuplicateCardsFromProgress";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  card: DuplicateCard;
  review: DuplicateReview;
};

const NAME_SIZE = 14;
/** The name's column fits the last width of a card, so no word ever jumps. */
const NAME_WIDTH = { "comparison-pair": 288, "offset-stack": 392 };

/** A record's name, its compared value and its ID in their fixed rows. */
export function DuplicateCandidateCopy({
  card,
  review: { input, accent, radius },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x, y, width, height, record, isRetained } = card;
  const path = ["groups", card.groupIndex, "records", card.index];
  const slotId = path.join(".");
  const container = { left: x, top: y, width, height, radius, stroke: 0.5 };
  const unsupportedGeometry = sketch.box.roughness ? "rough-box" : undefined;
  const nameFit = { slotId: `${slotId}.label`, fieldPath: [...path, "label"] };
  return (
    <g>
      <LabelInRoom
        fit={{ ...nameFit, container, unsupportedGeometry }}
        text={record.label}
        x={x + 4}
        y={y + 18}
        width={NAME_WIDTH[input.finalView]}
        fontSize={NAME_SIZE}
        maxLines={3}
        bottom={y + VALUE_ROW.top}
      />
      <CandidateLiteral
        slotId={`${slotId}.comparisonValue`}
        fieldPath={[...path, "comparisonValue"]}
        container={container}
        value={record.comparisonValue}
        x={x + 3}
        y={y + 76}
      />
      {input.showRecordIds ? (
        <CandidateLiteral
          slotId={`${slotId}.id`}
          fieldPath={[...path, "id"]}
          container={container}
          value={record.id}
          x={x + 12}
          y={y + 100}
          color={isRetained ? accent : color.textMuted}
        />
      ) : undefined}
    </g>
  );
}
