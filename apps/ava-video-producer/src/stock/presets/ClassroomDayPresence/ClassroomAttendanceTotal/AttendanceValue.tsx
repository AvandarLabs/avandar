import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ReactNode } from "react";

type Props = { state: string; x: number; value: number; input: Input };

/** Paints the current attendance total and measures the totals for each day. */
export function AttendanceValue({
  state,
  x,
  value,
  input,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const envelopeTexts = _getDayTotals(input, state);
  const slot = getWrappedSlotFromHint({
    item: "classroom-day-presence",
    tokenPath: "text.graphic.data",
    role,
    text: _formatTotal(value, state, input.learners.length),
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
  if (!measured) {
    return null;
  }
  return measured.profile === "classic" ? (
    <ClassicFitText fitted={measured} color={role.color} />
  ) : (
    <GenericFitText fitted={measured} color={role.color} slotId={slot.slotId} />
  );
}

function _formatTotal(total: number, state: string, count: number): string {
  return state === "present" ? `${total} / ${count}` : String(total);
}

function _getDayTotals(input: Input, state: string): string[] {
  const count = input.learners.length;
  return input.days.map((day) => {
    const total =
      state === "roster"
        ? count
        : day.records.filter((record) => {
            return record.state === state;
          }).length;
    return _formatTotal(total, state, count);
  });
}
