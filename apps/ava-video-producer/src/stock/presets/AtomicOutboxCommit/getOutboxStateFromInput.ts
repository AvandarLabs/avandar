import { OUTBOX_CUES } from "./outboxCues.constants";
import type { Input } from "./AtomicOutboxCommit.schema";

/** What the transaction has come to on a frame. */
export type OutboxState = {
  /** Whether the outcome has been reached. */
  isResolved: boolean;
  /** Whether both halves are lasting now. */
  isCommitted: boolean;
  /** Which value and which word the record shows. */
  shown: "before" | "after";
};

/** The one state that both halves, the stamp and the words are drawn from. */
export function getOutboxStateFromInput({
  outcome,
  frame,
}: Readonly<Pick<Input, "outcome"> & { frame: number }>): OutboxState {
  const isResolved = frame >= OUTBOX_CUES.outcome;
  const isCommitted = isResolved && outcome === "commit";
  return { isResolved, isCommitted, shown: isCommitted ? "after" : "before" };
}
