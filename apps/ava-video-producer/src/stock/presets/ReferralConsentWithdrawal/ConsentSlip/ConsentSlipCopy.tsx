import { ConsentCheckedLabel } from "../ConsentCheckedLabel";
import type { useConsentSlipPresentation } from "./useConsentSlipPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useConsentSlipPresentation>,
  "turn" | "index" | "input" | "permission"
>;
/** Render the consent slip copy. */
export function ConsentSlipCopy(props: Readonly<Props>): ReactNode {
  const statusText =
    props.turn > 0.5
      ? props.input.labels.withdrawn
      : props.input.labels.permitted;
  return (
    <g opacity={Math.abs(2 * props.turn - 1)}>
      <g>
        <ConsentCheckedLabel
          slotId={`permissions.${props.index}.recipient`}
          text={props.permission.recipient}
        />
        <ConsentCheckedLabel
          slotId={`permissions.${props.index}.status`}
          text={statusText}
        />
      </g>
      {props.input.showPurpose ? (
        <g>
          <ConsentCheckedLabel
            slotId={`permissions.${props.index}.purpose`}
            text={props.permission.purpose}
          />
        </g>
      ) : undefined}
    </g>
  );
}
