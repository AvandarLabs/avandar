import { BoundaryCheckedSlot } from "../BoundaryCheckedSlot";
import type { useRequestDispositionPresentation } from "./useRequestDispositionPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useRequestDispositionPresentation>,
  "input"
>;
/** Render the request disposition caption. */
export function RequestDispositionCaption(props: Readonly<Props>): ReactNode {
  const slotId =
    props.input.request.placement === "defer"
      ? "labels.deferred"
      : "labels.rescheduled";
  return (
    <g data-disposition-caption={props.input.request.placement}>
      <BoundaryCheckedSlot slotId={slotId} />
    </g>
  );
}
