import { type Input } from "../../PredicatePushdownBoundary.schema";
import { valLte } from "@avandar/utils";

/**
 * Makes fresh fixture state for visible transfer accounting waits for
 * arrival and distinguishes each denominator.
 */
export function makeVisibleTransferAccountingWaitsExpectedFromInput({
  input,
  frame,
  numSelected,
}: Readonly<{
  input: Readonly<Input>;
  frame: number;
  numSelected: number;
}>): Array<{
  kind: string;
  label: string;
  value: number;
}> {
  // Copies land from f106 on, the last of several on f118.
  const numArrived = Array.from({ length: numSelected }, (_, index) => {
    return 106 + Math.round((12 * index) / Math.max(1, numSelected - 1));
  }).filter(valLte(frame)).length;
  return [
    { kind: "source", label: input.labels.source, value: input.rows.length },
    ...(frame >= 87
      ? [
          {
            kind: "excluded",
            label: input.labels.retained,
            value: input.rows.length - numSelected,
          },
        ]
      : []),
    ...(frame >= 106
      ? [
          {
            kind: "transferred",
            label: input.labels.transferred,
            value: numArrived,
          },
        ]
      : []),
  ];
}
