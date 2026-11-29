import { ConsentCheckedLabel } from "../ConsentCheckedLabel";
import type { useConsentSlipPresentation } from "./useConsentSlipPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useConsentSlipPresentation>,
  "turn" | "index" | "input" | "permission"
>;
/** Render the consent slip copy. */
export function ConsentSlipCopy({
  turn,
  input,
  index,
  permission,
}: Readonly<Props>): ReactNode {
  const statusText =
    turn > 0.5 ? input.labels.withdrawn : input.labels.permitted;
  return (
    <g opacity={Math.abs(2 * turn - 1)}>
      <g>
        <ConsentCheckedLabel
          slotId={`permissions.${index}.recipient`}
          text={permission.recipient}
        />
        <ConsentCheckedLabel
          slotId={`permissions.${index}.status`}
          text={statusText}
        />
      </g>
      {input.showPurpose ? (
        <g>
          <ConsentCheckedLabel
            slotId={`permissions.${index}.purpose`}
            text={permission.purpose}
          />
        </g>
      ) : undefined}
    </g>
  );
}
