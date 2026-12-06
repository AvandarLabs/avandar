import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getRecordPlacementsFromInputAndFrame } from "./getRecordPlacementsFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  record: ReturnType<typeof getRecordPlacementsFromInputAndFrame>[number];
  accent: string;
};
/** A visible key follows its unique record through receipt and placement. */
export function ReceiptToken({ record, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const recordIndex = record.key - 1;
  const token = {
    x: record.x - 13,
    y: record.y - 12,
    width: 26,
    height: 16,
    rx: scales.corner(3),
  };
  return (
    <g>
      <StockRect
        data-record-token={record.id}
        data-event-bin={record.eventBinId}
        {...token}
        fill={tokens.color.surface}
        stroke={record.firstSnapshot === 1 ? accent : tokens.color.accentAlt}
      />
      <LabelSlots
        fits={[
          {
            slotId: `tokens.${recordIndex}.key`,
            fieldPath: ["records", recordIndex, "id"],
            unsupportedGeometry: tokens.sketch.box.roughness
              ? "rough-box"
              : undefined,
            container: {
              left: token.x,
              top: token.y,
              width: token.width,
              height: token.height,
              radius: token.rx,
              stroke: 0.5,
            },
          },
        ]}
        labels={[[String(record.key), record.x - 9, record.y, 20, 12, 1]]}
      />
    </g>
  );
}
