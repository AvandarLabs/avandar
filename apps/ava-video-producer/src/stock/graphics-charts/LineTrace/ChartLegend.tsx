import { Text } from "../../graphics-common/Text";
import { TraceReferenceLabel } from "./TraceReferenceLabel";
import type { Drawing } from "./LineTrace.types";
import type { ReactNode } from "react";

type Props = Drawing;

const FIRST_TICK_FIT = { slotId: "axis.first", fieldPath: ["points"] } as const;
const LAST_TICK_FIT = { slotId: "axis.last", fieldPath: ["points"] } as const;
const SERIES_LABEL_FIT = {
  slotId: "seriesLabel",
  fieldPath: ["seriesLabel"],
  width: 105,
  classicReference: { fontId: "arial", fontSize: 15, width: 105 },
} as const;
/** Renders the chart legend layer for LineTrace. */
export function ChartLegend({
  input,
  accent,
  color,
  atomic,
}: Readonly<Pick<Props, "input" | "accent" | "color" | "atomic">>): ReactNode {
  return (
    <>
      <Text role="footnote" x={121} y={491} fit={FIRST_TICK_FIT}>
        01
      </Text>
      <Text role="footnote" x={839} y={491} anchor="end" fit={LAST_TICK_FIT}>
        {String(input.points.length).padStart(2, "0")}
      </Text>
      <circle cx={121} cy={543} r={4} fill={accent} />
      <Text role="note" x={137} y={548} fit={SERIES_LABEL_FIT}>
        {input.seriesLabel}
      </Text>
      <TraceReferenceLabel
        label={input.referenceLabel}
        isVisible={input.showReference}
        color={color.accentAlt}
        opacity={atomic.opacity["50"]}
      />
    </>
  );
}
