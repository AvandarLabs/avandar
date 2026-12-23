import { StockRect } from "../../primitives/StockRect";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  observation: Input["observations"][number];
  x: number;
  selected: boolean;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

/** The source tile retains its original selected outline and dimensions. */
export function PickerObservationTile({
  observation,
  x,
  selected,
  accent,
  tokens,
  scales,
}: Readonly<Props>): ReactNode {
  return (
    <StockRect
      data-observation-tile={observation.id}
      x={x}
      y={160}
      width={144}
      height={132}
      fill={tokens.color.surface}
      stroke={selected ? accent : tokens.color.line}
      strokeWidth={scales.stroke(
        selected ? tokens.stroke.emphasis : tokens.stroke.hairline,
      )}
    />
  );
}
