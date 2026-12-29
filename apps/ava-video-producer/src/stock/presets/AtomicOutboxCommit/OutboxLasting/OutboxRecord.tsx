import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutboxCard } from "../OutboxCard";
import { useOutboxCardBox } from "../useOutboxCardBox";
import { OutboxCardWords } from "./OutboxCardWords";
import type { Input } from "../AtomicOutboxCommit.schema";
import type { OutboxState } from "../getOutboxStateFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; state: OutboxState; accent: string };

/** The lasting local value, with the identifier of the edit that made it. */
export function OutboxRecord({
  input: { change, copy, showIdentifier },
  state: { shown, isCommitted },
  accent,
}: Readonly<Props>): ReactNode {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const box = useOutboxCardBox({ side: "local", kind: "lasting" });
  return (
    <g
      data-local-durable={isCommitted}
      data-local-value={change[shown]}
      data-correlation-id={change.id}
    >
      <OutboxCard
        name="record"
        box={box}
        fill={color.elevated}
        stroke={isCommitted ? accent : text.graphic.data.color}
      />
      <OutboxCardWords
        box={box}
        heading={{
          text: copy[shown],
          fit: { slotId: `copy.${shown}`, fieldPath: ["copy", shown] },
        }}
        value={{
          text: change[shown],
          slotId: `durable.${shown}`,
          fieldPath: ["change", shown],
        }}
        identifier={
          isCommitted && showIdentifier
            ? { text: change.id, slotId: "durable.id" }
            : undefined
        }
      />
    </g>
  );
}
