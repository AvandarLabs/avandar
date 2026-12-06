import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  canvasOffset: { x: number; y: number };
  portion: number;
  amount: number;
  reveal: number;
  color: string;
};

function _getAmountFieldPath({
  index,
  portion,
}: Readonly<Pick<Props, "index" | "portion">>): ReadonlyArray<string | number> {
  if (portion === 1) {
    return ["arrangement", "rateBasisPoints"];
  }
  return [
    "periods",
    index,
    portion === 0 ? "operatingOutflowMinor" : "receiptsMinor",
  ];
}

/** Exact optional monetary labels retain the common minor-unit convention. */
export function RevenueAmount({
  input,
  index,
  canvasOffset,
  portion,
  amount,
  reveal,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-amount={portion} opacity={reveal}>
      <circle cx={8 + portion * 115} cy={105} r={4} fill={color} />
      <MeasuredSvgText
        role="data"
        offset={canvasOffset}
        fit={{
          slotId: `periods.${index}.amounts.${portion}`,
          fieldPath: _getAmountFieldPath({ index, portion }),
        }}
      >
        <text
          x={18 + portion * 115}
          y={110}
          fill={tokens.color.text}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
        >
          {(amount / input.money.minorUnitsPerUnit).toFixed(
            input.money.minorUnitsPerUnit === 100 ? 2 : 0,
          )}
        </text>
      </MeasuredSvgText>
    </g>
  );
}
