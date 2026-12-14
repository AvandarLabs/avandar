import { Text } from "../../graphics-common/Text";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { TRANSFER_CUE } from "./evidenceTiming";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
const HEADING_FITS = [
  { slotId: "copy.context", fieldPath: ["copy", "context"] },
  { slotId: "labels.column", fieldPath: ["labels", "column"] },
  { slotId: "copy.source", fieldPath: ["copy", "source"] },
  { slotId: "copy.result", fieldPath: ["copy", "result"] },
  {
    slotId: "labels.provisional",
    fieldPath: ["labels", "provisional"],
  },
  { slotId: "labels.rows", fieldPath: ["labels", "rows"] },
];

function _getPolicyFits(
  isWidened: boolean,
): Parameters<typeof LabelSlots>[0]["fits"] {
  return [
    {
      slotId: isWidened ? "labels.text" : "labels.review",
      fieldPath: ["labels", isWidened ? "text" : "review"],
    },
  ];
}

/**
 * Column captions retain provisional source context and explicit policy state.
 */
export function TypeEvidenceHeadings({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const isWidened = input.policy === "widen-to-text";
  return (
    <g>
      <LabelSlots
        fits={HEADING_FITS}
        labels={[
          [input.copy.context, 40, 30, 880, 16, 2],
          [input.labels.column, 40, 82, 880, 20, 2],
          [input.copy.source, 64, 140, 330, 12, 3],
          [input.copy.result, 540, 140, 330, 12, 3],
          [input.labels.provisional, 64, 195, 400, 12, 2],
          [input.labels.rows, 40, 558, 800, 14, 2],
        ]}
      />
      {frame >= TRANSFER_CUE ? (
        <LabelSlots
          fits={_getPolicyFits(isWidened)}
          labels={[
            [
              isWidened ? input.labels.text : input.labels.review,
              540,
              195,
              400,
              12,
              2,
            ],
          ]}
        />
      ) : undefined}
      <Text
        x={900}
        y={558}
        anchor="end"
        fit={{ slotId: "rowCount", fieldPath: ["values"] }}
      >
        {input.values.length}
      </Text>
    </g>
  );
}
