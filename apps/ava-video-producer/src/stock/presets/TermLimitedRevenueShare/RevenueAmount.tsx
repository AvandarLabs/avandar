import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { buildRevenueAmountLabel } from "./RevenueShareTextGeometry";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  periodIndex: number;
  input: Input;
  portion: number;
  amount: number;
  reveal: number;
  color: string;
};

function _formatAmountIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/** Exact optional monetary labels retain the common minor-unit convention. */
export function RevenueAmount(props: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(
    `periods.${props.periodIndex}.amounts.${props.portion}`,
  );
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatAmountIssues(measured.issues));
  }
  const localX = 18 + props.portion * 115;
  const formatted = buildRevenueAmountLabel(
    props.amount,
    props.input.money.minorUnitsPerUnit,
  );
  return (
    <g data-amount={props.portion} opacity={props.reveal}>
      <circle cx={8 + props.portion * 115} cy={105} r={4} fill={props.color} />
      {measured.value.profile === "generic" ? (
        <GenericText
          x={localX}
          y={110}
          anchor="start"
          fill={tokens.color.text}
          role={slot.role}
          style={measured.value.style}
          run={measured.value.layout.lines[0]?.run}
          slotId={slot.slotId}
        >
          {slot.text}
        </GenericText>
      ) : (
        <text
          x={localX}
          y={110}
          fill={tokens.color.text}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
        >
          {formatted}
        </text>
      )}
    </g>
  );
}
