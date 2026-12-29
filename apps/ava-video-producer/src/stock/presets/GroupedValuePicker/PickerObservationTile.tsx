import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  observation: Input["observations"][number];
  x: number;
  selected: boolean;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  strokeWidth: number;
};

/** The source tile retains its original selected outline and dimensions. */
export function PickerObservationTile({
  observation,
  x,
  selected,
  accent,
  tokens,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  return (
    <SteadyRect
      data-observation-tile={observation.id}
      x={x}
      y={160}
      width={144}
      height={132}
      fill={tokens.color.surface}
      stroke={selected ? accent : tokens.color.line}
      strokeWidth={strokeWidth}
    />
  );
}
