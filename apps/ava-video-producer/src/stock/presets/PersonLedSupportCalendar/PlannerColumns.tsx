import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = { input: Input; board: TextFitContainer };
function _getDayLabelFits({
  column,
  board,
  isRough,
}: Readonly<{
  column: number;
  board: TextFitContainer;
  isRough: boolean;
}>): Parameters<typeof LabelSlots>[0]["fits"] {
  return [
    {
      slotId: `days.${column}.label`,
      fieldPath: ["days", column, "label"],
      container: board,
      unsupportedGeometry: isRough ? "rough-pill" : undefined,
    },
  ];
}

/** Day headings remain outside the participant's handling corridor. */
export function PlannerColumns({ input, board }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const isRough = Boolean(tokens.sketch.box.roughness);
  return (
    <g>
      {input.days.map((day, column) => {
        return (
          <g key={day.id}>
            <LabelSlots
              fits={_getDayLabelFits({ column, board, isRough })}
              labels={[
                [
                  day.label,
                  248 + (column * 540) / input.days.length,
                  134,
                  540 / input.days.length - 16,
                  12,
                  4,
                ],
              ]}
            />
            {input.timeBands.map((band, row) => {
              return (
                <StockRect
                  key={band.id}
                  data-planner-cell={`${column},${row}`}
                  x={240 + (column * 540) / input.days.length}
                  y={214 + (row * 228) / input.timeBands.length}
                  width={540 / input.days.length}
                  height={228 / input.timeBands.length}
                  fill="none"
                  stroke={tokens.color.line}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
