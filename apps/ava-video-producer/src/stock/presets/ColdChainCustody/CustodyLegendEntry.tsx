import { match } from "ts-pattern";
import { CustodyCount } from "./CustodyCount";
import { CustodyFactMark, type CustodyFact } from "./CustodyFactMark";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ColdChainCustody.schema";
import type { EntryPlace } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Checkpoint = Input["crates"][number]["checkpoints"][number];

/** One meaning of a mark: the words for it, and the facts it counts. */
export type LegendEntry = {
  captionKey: keyof Input["copy"];
  fact: CustodyFact;
};

type Props = LegendEntry & {
  input: Input;
  place: EntryPlace;
  /** Its column and row, which also name its tally. */
  cell: string;
  /** How far the counts have come in. Undefined before they are known. */
  receipt: number | undefined;
  accent: string;
};

function _isRecorded({
  checkpoint,
  fact,
}: Readonly<{ checkpoint: Checkpoint; fact: CustodyFact }>): boolean {
  return match(fact)
    .with({ kind: "monitoring" }, ({ value }) => {
      return checkpoint.state === value;
    })
    .with({ kind: "acknowledgement" }, ({ value }) => {
      return checkpoint.acknowledged === value;
    })
    .with({ kind: "seal" }, ({ value }) => {
      return checkpoint.seal === value;
    })
    .exhaustive();
}

/**
 * One mark with its meaning. Its tally counts the containers that arrived
 * with this fact, so it reads the last stop and none of the earlier ones.
 */
export function CustodyLegendEntry({
  input,
  place,
  cell,
  receipt,
  accent,
  captionKey,
  fact,
}: Readonly<Props>): ReactNode {
  const tally = input.crates.filter(({ checkpoints }) => {
    return _isRecorded({
      checkpoint: checkpoints[checkpoints.length - 1],
      fact,
    });
  }).length;
  const { markX, markY, label } = place;
  return (
    <g>
      <CustodyFactMark {...fact} x={markX} y={markY} accent={accent} />
      <SceneLabel
        {...label}
        text={input.copy[captionKey]}
        fit={{ slotId: `copy.${captionKey}`, fieldPath: ["copy", captionKey] }}
      />
      {input.showLedger && receipt !== undefined ? (
        <g opacity={receipt}>
          <CustodyCount
            numCrates={tally}
            slotId={`totals.${captionKey}`}
            x={markX}
            y={{ top: markY + 10 }}
            tally={cell}
          />
        </g>
      ) : undefined}
    </g>
  );
}
