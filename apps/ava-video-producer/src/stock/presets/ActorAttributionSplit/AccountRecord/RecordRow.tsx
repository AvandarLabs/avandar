import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { AccountStamp } from "../AccountStamp";
import { ENTRY_CUES } from "../attributionCues.constants";
import { ROW } from "../attributionLayout.constants";
import { CenteredLabel } from "../CenteredLabel";
import { getEntryAccount } from "../getAttributionPlaces";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ActorAttributionSplit.schema";
import type { AttributionType } from "../useAttributionType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  event: Input["events"][number];
  index: number;
  color: string;
  type: Pick<AttributionType, "row" | "entryWidth">;
  ledger: TextFitContainer;
};

/**
 * One entry of the record and the account it was made with. Its place is
 * empty until its mark has landed. Then it stays as it is.
 */
export function RecordRow({
  input,
  event,
  index,
  type: { row, entryWidth },
  ...props
}: Readonly<Props>): ReactNode {
  const outline = useCappedStroke("hairline");
  const { accountIndex } = getEntryAccount({ input, event });
  const account = input.accounts[accountIndex];
  const { left, right, height, tops } = ROW;
  const x = left + entryWidth + ROW.between;
  return (
    <g
      data-event={event.id}
      data-account={account.id}
      opacity={props.frame < ENTRY_CUES[index].write ? 0 : 1}
    >
      <CenteredLabel
        x={left}
        width={entryWidth}
        text={event.label}
        middle={tops[index] + height / 2}
        height={height - outline}
        type={row}
        fit={{
          slotId: `events.${index}.label`,
          fieldPath: ["events", index, "label"],
          container: props.ledger,
        }}
      />
      <g data-stamp-event={event.id}>
        <AccountStamp
          label={account.label}
          accountIndex={accountIndex}
          color={props.color}
          slotId={`events.${index}.account`}
          bounds={{ x, y: tops[index], width: right - x, height }}
          card="elevated"
          type={row}
        />
      </g>
    </g>
  );
}
