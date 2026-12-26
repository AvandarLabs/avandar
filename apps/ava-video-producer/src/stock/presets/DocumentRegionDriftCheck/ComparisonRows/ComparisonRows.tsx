import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROWS, SIDES } from "../driftLayout.constants";
import { SetupFadeIn } from "../SetupFadeIn";
import { getCellBox } from "./comparisonRows.constants";
import { RowCell } from "./RowCell";
import { RowResult } from "./RowResult";
import { useValueSize } from "./useValueSize";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

const CELLS = ROWS.flatMap((row) => {
  return SIDES.map((side) => {
    return { row, side };
  });
});

/** Header and fingerprint of both pages, each compared on its own cue. */
export function ComparisonRows({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const valueSize = useValueSize(input);
  return (
    <>
      <SetupFadeIn frame={frame}>
        {CELLS.map((cell) => {
          const name = `${cell.side}.${cell.row}`;
          return (
            <SteadyRect
              key={name}
              data-row-cell={name}
              {...getCellBox(cell)}
              rx={scales.corner(corner.chip)}
              fill={color.surface}
              {...{ stroke, strokeWidth }}
            />
          );
        })}
      </SetupFadeIn>
      {ROWS.map((row) => {
        return <RowResult key={row} {...{ input, row, frame, accent }} />;
      })}
      <SetupFadeIn frame={frame}>
        {CELLS.map((cell) => {
          const name = `${cell.side}.${cell.row}`;
          return <RowCell key={name} {...{ ...cell, input, valueSize }} />;
        })}
      </SetupFadeIn>
    </>
  );
}
