import { FitText } from "../../primitives/FitText/FitText";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["priorRecords"][number];
  index: number;
};

function _getReceiptContainer({
  index,
  radius,
}: Readonly<{ index: number; radius: number }>): TextFitContainer {
  return {
    left: 48,
    top: 524 + index * 38,
    width: 864,
    height: 34,
    radius,
    stroke: 0.5,
  };
}

/** Where each field of a receipt stands, seen from the first receipt. */
const LINES = [
  { field: "recipient", x: 58, y: 536, width: 410 },
  { field: "dateLabel", x: 490, y: 536, width: 410 },
  { field: "summary", x: 58, y: 552, width: 844 },
] as const;

/** The place in the input a line comes from, and the card it must stay on. */
function _getReceiptFit({
  index,
  field,
  container,
}: Readonly<{
  index: number;
  field: string;
  container: TextFitContainer;
}>): TextFitHint {
  return {
    slotId: `priorRecords.${index}.${field}`,
    fieldPath: ["priorRecords", index, field],
    container,
  };
}

/** Paints one of SharingHistory's preserved prior receipts. */
export function HistoryReceipt({ record, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useCardInk("surface");
  const container = _getReceiptContainer({
    index,
    radius: scales.corner(tokens.corner.chip),
  });
  return (
    <g data-record={record.id}>
      <SteadyRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      {LINES.map(({ field, x, y, width }) => {
        return (
          <FitText
            key={field}
            fit={_getReceiptFit({ index, field, container })}
            text={record[field]}
            x={x}
            y={y + index * 38}
            width={width}
            fontSize={12}
            maxLines={1}
            color={ink}
            normalizeWhitespace
            breakLongWords
          />
        );
      })}
    </g>
  );
}
