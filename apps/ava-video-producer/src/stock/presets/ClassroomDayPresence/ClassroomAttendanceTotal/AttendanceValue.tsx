import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ReactNode } from "react";

type Props = { state: string; x: number; value: number; input: Input };

function _formatTotal({
  total,
  state,
  count,
}: Readonly<{ total: number; state: string; count: number }>): string {
  return state === "present" ? `${total} / ${count}` : String(total);
}

function _getDayTotals({
  input,
  state,
}: Readonly<{ input: Input; state: string }>): string[] {
  const count = input.learners.length;
  return input.days.map((day) => {
    const total =
      state === "roster"
        ? count
        : day.records.filter((record) => {
            return record.state === state;
          }).length;
    return _formatTotal({ total, state, count });
  });
}

/** Paints the current attendance total and measures the totals for each day. */
export function AttendanceValue({
  state,
  x,
  value,
  input,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const envelopeTexts = _getDayTotals({ input, state });
  const slot = getWrappedSlotFromHint({
    item: "classroom-day-presence",
    tokenPath: "text.graphic.data",
    role,
    text: _formatTotal({ total: value, state, count: input.learners.length }),
    x,
    y: 592,
    width: 194,
    fontSize: 14,
    maxLines: 1,
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: { slotId: `totals.${state}`, fieldPath: ["days"] },
  });
  const measured = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts },
  });
  return <PaintedFitText fitted={measured} />;
}
