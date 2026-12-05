import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { EvolutionAddedValue } from "./EvolutionAddedValue";
import { EvolutionRowBackdrop } from "./EvolutionRowBackdrop";
import { useEvolutionRowFit } from "./useEvolutionRowFit";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["earlierRecords"][number] & { addedValue?: string | null };
  x: number;
  y: number;
  accent: string;
  expansion: number;
  missingLabel: string;
  missingOpacity: number;
  isLater?: boolean;
  recordIndex?: number;
  offsetY?: number;
};
/** Retained identity, original value and explicit absent collection value. */
export function EvolutionRow(props: Readonly<Props>): ReactNode {
  const {
    record,
    x,
    y,
    accent,
    expansion,
    missingOpacity,
    isLater = false,
  } = props;
  const { labels, fits, isMissing } = useRowLabels({ ...props, isLater });
  return (
    <g
      data-earlier-record={isLater ? undefined : record.id}
      data-later-record={isLater ? record.id : undefined}
    >
      <EvolutionRowBackdrop
        id={record.id}
        {...{ x, y, accent, expansion, isLater }}
      />
      {fits ? (
        <>
          <LabelSlots fits={fits.slice(0, 3)} labels={labels.slice(0, 3)} />
          <EvolutionAddedValue
            id={record.id}
            fit={fits[3]}
            label={labels[3]}
            isMissing={isMissing}
            opacity={missingOpacity}
          />
        </>
      ) : null}
    </g>
  );
}

function useRowLabels({
  record,
  x,
  y,
  expansion,
  missingLabel,
  isLater,
  recordIndex,
  offsetY = 0,
}: Readonly<Omit<Props, "accent" | "missingOpacity">>) {
  const isMissing = !isLater || record.addedValue === null;
  const fieldPrefix =
    recordIndex === undefined
      ? ["laterRecord"]
      : ["earlierRecords", recordIndex];
  const addedValue = isMissing
    ? missingLabel
    : (record.addedValue ?? missingLabel);
  const labels: Parameters<typeof LabelSlots>[0]["labels"] = [
    [record.label, x + 14, y + 16, 294, 12, 2],
    [record.id, x + 14, y + 52, 280, 12, 1],
    [record.recordedValue, x + 310, y + 15, 195, 12, 3],
    [addedValue, x + 535, y + 15, 230, 12, 3],
  ];
  const fits = useEvolutionRowFit({
    labels,
    fieldPrefix,
    isMissing,
    x,
    y,
    offsetY,
    expansion,
  });
  return { labels, fits, isMissing };
}
