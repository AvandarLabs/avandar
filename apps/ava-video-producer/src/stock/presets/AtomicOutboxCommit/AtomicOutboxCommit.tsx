import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getAtomicOutboxTextSlots } from "./getAtomicOutboxTextSlots/getAtomicOutboxTextSlots";
import { OutboxCommitMarks } from "./OutboxCommitMarks/OutboxCommitMarks";
import { OutboxDurableState } from "./OutboxDurableState";
import { OutboxEnclosure } from "./OutboxEnclosure";
import { OutboxOutcome } from "./OutboxOutcome";
import { OutboxProposal } from "./OutboxProposal";
import { UNMOUNT_CUE } from "./outboxShape";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";
/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
const HEADER_SLOT_IDS = [
  "copy.context",
  "change.recordLabel",
  "labels.local",
  "labels.outbox",
] as const;
/** A single sheet and latch create both durable effects or withdraw both. */
export function AtomicOutboxCommit({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getAtomicOutboxTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={HEADER_SLOT_IDS} />
        <OutboxEnclosure />
        <OutboxDurableState input={input} frame={frame} accent={accent} />
        {frame < UNMOUNT_CUE
          ? (["local", "journal"] as const).map((side) => {
              return (
                <OutboxProposal
                  key={side}
                  input={input}
                  frame={frame}
                  side={side}
                  accent={accent}
                />
              );
            })
          : undefined}
        <OutboxCommitMarks input={input} frame={frame} accent={accent} />
        <OutboxOutcome input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
