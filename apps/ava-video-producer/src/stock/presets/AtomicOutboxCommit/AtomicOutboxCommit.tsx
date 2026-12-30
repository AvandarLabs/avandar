import { getOutboxStateFromInput } from "./getOutboxStateFromInput";
import { OutboxClamp } from "./OutboxClamp";
import { OutboxDraft } from "./OutboxDraft/OutboxDraft";
import { OutboxFrame } from "./OutboxFrame";
import { OutboxHeadings } from "./OutboxHeadings";
import { OutboxJournal } from "./OutboxLasting/OutboxJournal";
import { OutboxRecord } from "./OutboxLasting/OutboxRecord";
import { OUTBOX_SIDES } from "./outboxLayout.constants";
import { OutboxOutcomeMark } from "./OutboxOutcome/OutboxOutcomeMark";
import { OutboxOutcomeWords } from "./OutboxOutcome/OutboxOutcomeWords";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/** Two drafts under one clamp become lasting on one frame, or neither does. */
export function AtomicOutboxCommit({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { change, copy, labels, outcome } = input;
  const state = getOutboxStateFromInput({ outcome, frame });
  const { isResolved, isCommitted } = state;
  return (
    <g>
      <OutboxHeadings {...{ change, copy, labels }} />
      <OutboxFrame />
      <OutboxRecord {...{ input, state, accent }} />
      <OutboxJournal {...{ input, state, accent }} />
      {OUTBOX_SIDES.map((side) => {
        return <OutboxDraft key={side} {...{ input, state, side, frame }} />;
      })}
      <OutboxClamp frame={frame} />
      {isResolved ? (
        <>
          <OutboxOutcomeMark {...{ isCommitted, accent }} />
          <OutboxOutcomeWords {...{ labels, isCommitted }} />
        </>
      ) : undefined}
    </g>
  );
}
