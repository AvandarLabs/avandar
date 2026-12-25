import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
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

function _getReceiptFits({
  index,
  container,
}: Readonly<{ index: number; container: TextFitContainer }>): TextFitHint[] {
  // The shared Classic path keeps its historical receipt admission.
  return ["recipient", "dateLabel", "summary"].map((field) => {
    return {
      slotId: `priorRecords.${index}.${field}`,
      fieldPath: ["priorRecords", index, field],
      container,
    };
  });
}

/** Paints one of SharingHistory's preserved prior receipts. */
export function HistoryReceipt({ record, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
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
      <LabelSlots
        fits={_getReceiptFits({ index, container })}
        labels={[
          [record.recipient, 58, 536 + index * 38, 410, 12, 1],
          [record.dateLabel, 490, 536 + index * 38, 410, 12, 1],
          [record.summary, 58, 552 + index * 38, 844, 12, 1],
        ]}
      />
    </g>
  );
}
