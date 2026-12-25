import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLAN_ROWS } from "../planLayout.constants";
import { LocalRowCells } from "./LocalRowCells";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  index: number;
  isSelected: boolean;
  showRows: boolean;
  /** How far the pass has marked this row, from 0 to 1. */
  progress: number;
  accent: string;
};

/** The heaviest edge that keeps two rows apart. */
const HEAVIEST = 2;

/** A row of the device's own table, and whether the question asks for it. */
export function LocalRow({
  row,
  index,
  isSelected,
  showRows,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const edge = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const markStroke = useCappedStroke("default");
  const quietColor = useQuietLineColor({ accent, on: "surface" });
  const ink = useCardInk("surface");
  const { left: x, width, height, mark } = PLAN_ROWS;
  const top = PLAN_ROWS.top + index * PLAN_ROWS.pitch;
  const isMarked = progress > 0;
  const isChosen = isSelected && isMarked;
  return (
    <g data-local-row={row.id}>
      <SteadyRect
        data-row-body={row.id}
        {...{ x, y: top, width, height }}
        fill={isChosen ? accent : "none"}
        fillOpacity={scales.wash(2 * alpha.tint) * progress}
        stroke={isChosen ? accent : color.line}
        strokeWidth={edge}
      />
      <LocalRowCells {...{ row, index, top, showRows, accent }} color={ink} />
      {isMarked ? (
        <g data-row-selected={isSelected ? row.id : undefined}>
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${mark} ${top + 17} ${isSelected ? "l6 5 l12 -12" : "h15"}`,
            }}
            profile={sketch.shape}
            stroke={isSelected ? accent : quietColor}
            strokeWidth={markStroke}
          />
        </g>
      ) : undefined}
    </g>
  );
}
