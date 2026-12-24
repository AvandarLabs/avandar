import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { PUSHDOWN_CUES } from "../pushdownCues.constants";
import { PUSHDOWN_SOURCE, PUSHDOWN_TRAY } from "../pushdownPlaces.constants";
import { PushdownCount } from "./PushdownCount";
import type { PushdownOutcome } from "../getPushdownOutcome";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { PushdownLayout } from "../usePushdownLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: PushdownLayout;
  outcome: PushdownOutcome;
  fontSize: number;
};

/** The columns of the counts, each under the rows it counts. */
const COLUMNS = {
  source: PUSHDOWN_SOURCE.key,
  excluded: PUSHDOWN_SOURCE.value,
  transferred: {
    x: PUSHDOWN_TRAY.left + PUSHDOWN_TRAY.inset,
    width: PUSHDOWN_TRAY.width - 2 * PUSHDOWN_TRAY.inset,
  },
};
type PushdownTotal = Readonly<{ kind: keyof typeof COLUMNS; value: number }>;

/** The counts are fully there a few frames after they appear. */
const FADE = 4;

/** All rows, those that stay, and the copies that landed so far. */
export function PushdownLedger({
  input,
  frame,
  layout,
  outcome: { numStopped, numArrived },
  fontSize,
}: Readonly<Props>): ReactNode {
  const { judged, land } = PUSHDOWN_CUES;
  const getCount = ({ kind, value }: PushdownTotal) => {
    const field = kind === "excluded" ? "retained" : kind;
    const name = { text: input.labels[field], fieldPath: ["labels", field] };
    const column = COLUMNS[kind];
    return { kind, value, name, column, input, layout, fontSize };
  };
  return (
    <g
      data-ledger="true"
      data-transferred={numArrived}
      data-excluded={numStopped}
    >
      <PushdownCount
        {...getCount({ kind: "source", value: input.rows.length })}
      />
      <CueFadeIn frame={frame} cue={judged} last={judged + FADE} step="press">
        <PushdownCount {...getCount({ kind: "excluded", value: numStopped })} />
      </CueFadeIn>
      <CueFadeIn frame={frame} cue={land} last={land + FADE} step="press">
        <PushdownCount
          {...getCount({ kind: "transferred", value: numArrived })}
        />
      </CueFadeIn>
    </g>
  );
}
