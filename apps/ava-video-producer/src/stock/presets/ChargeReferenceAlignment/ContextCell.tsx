import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELLS, getRowTop } from "./chargePlaceHelpers";
import { ContextValue } from "./ContextValue";
import type { ContextField } from "./CONTEXT_FIELDS.constants";
import type { ReactNode } from "react";

type Props = {
  source: "invoice" | "reference";
  field: ContextField;
  index: number;
  x: number;
  value: string;
  stroke: string;
  strokeWidth: number;
};

/** One value of a source, whole inside its own cell. */
export function ContextCell({
  source,
  field,
  index,
  x,
  value,
  ...outline
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { width, height } = CELLS;
  const box = { x, y: getRowTop(index), width, height };
  return (
    <g>
      <SteadyRect
        data-invoice-window={source === "invoice" ? field : undefined}
        data-reference-window={source === "reference" ? field : undefined}
        {...{ ...box, ...outline }}
        rx={scales.corner(corner.chip)}
        fill={color.surface}
      />
      <ContextValue {...{ value, box }} fieldPath={[source, field]} />
    </g>
  );
}
