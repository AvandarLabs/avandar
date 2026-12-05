import { Text } from "../../graphics-common/Text";
import type { Drawing } from "./LineTrace.types";
import type { ReactNode } from "react";

const REFERENCE_LABEL_FIT = {
  slotId: "referenceLabel",
  fieldPath: ["referenceLabel"],
  width: 170,
  classicReference: { fontId: "arial", fontSize: 15, width: 170 },
} as const;

/** Renders the reference series label and its accent dot for ChartLegend. */
export function TraceReferenceLabel(props: Readonly<Drawing>): ReactNode {
  return (
    <>
      <circle
        cx={260}
        cy={543}
        r={4}
        fill={props.color.accentAlt}
        fillOpacity={props.atomic.opacity["50"]}
      />
      <Text role="note" x={276} y={548} fit={REFERENCE_LABEL_FIT}>
        {props.input.referenceLabel}
      </Text>
    </>
  );
}
