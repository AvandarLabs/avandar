import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROW_CUES } from "../driftCues.constants";
import { SIDES } from "../driftLayout.constants";
import { getCellBox } from "./comparisonRows.constants";
import { RowSign } from "./RowSign";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { RowName } from "../driftLayout.constants";
import type { ReactNode } from "react";

type Props = { input: Input; row: RowName; frame: number; accent: string };

/** The answer of one row: both of its cells lit at once, and a sign. */
export function RowResult({
  input,
  row,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("emphasis");
  // Exact on purpose: one space more is another text.
  const isEqual = input.saved[row] === input.current[row];
  const stroke = isEqual ? accent : color.highlight;
  return (
    <CueFadeIn frame={frame} {...ROW_CUES[row]} data-row-result={row}>
      {SIDES.map((side) => {
        return (
          <SteadyRect
            key={side}
            data-lit-cell={side}
            {...getCellBox({ row, side })}
            rx={scales.corner(corner.chip)}
            fill="none"
            {...{ stroke, strokeWidth }}
          />
        );
      })}
      <RowSign {...{ row, isEqual }} color={stroke} />
    </CueFadeIn>
  );
}
