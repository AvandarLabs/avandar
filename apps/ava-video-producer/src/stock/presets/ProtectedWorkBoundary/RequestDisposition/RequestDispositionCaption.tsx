import { BoundaryCheckedSlot } from "../BoundaryCheckedSlot";
import type { useRequestDispositionPresentation } from "./useRequestDispositionPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useRequestDispositionPresentation>,
  "input"
>;
/** Render the request disposition caption. */
export function RequestDispositionCaption({
  input,
}: Readonly<Props>): ReactNode {
  const slotId =
    input.request.placement === "defer"
      ? "labels.deferred"
      : "labels.rescheduled";
  return (
    <g data-disposition-caption={input.request.placement}>
      <BoundaryCheckedSlot slotId={slotId} />
    </g>
  );
}
