import { SpecimenCheckedLabel } from "./SpecimenCheckedLabel";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input; transferred: number };

/** Source identity, tube count and material are independent quantities. */
export function AliquotLedger({
  input,
  transferred,
}: Readonly<Props>): ReactNode {
  const rows = [
    { key: "source", liveText: undefined },
    { key: "tubes", liveText: undefined },
    { key: "parentVolume", liveText: undefined },
    { key: "transferred", liveText: transferred.toFixed(1) },
    {
      key: "remainder",
      liveText: (input.parent.volume - transferred).toFixed(1),
    },
  ] as const;
  return (
    <g>
      {rows.map(({ key, liveText }) => {
        return (
          <g key={key}>
            <SpecimenCheckedLabel slotId={`copy.${key}`} />
            <SpecimenCheckedLabel slotId={`ledger.${key}`} text={liveText} />
          </g>
        );
      })}
    </g>
  );
}
