import { CoordinationCheckedLabel } from "../CoordinationCheckedLabel";
import { OpenPlaceKey } from "./OpenPlaceKey";
import type { ReactNode } from "react";

type Props = {
  placeId: string;
  index: number;
  x: number;
  accent: string;
};
/** One open place's lettered key beside the unassigned caption. */
export function OpenRequestCaption({
  placeId,
  index,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g data-unassigned-caption={placeId}>
      <OpenPlaceKey index={index} x={x} accent={accent} />
      <CoordinationCheckedLabel slotId={`openRequests.${index}.label`} />
    </g>
  );
}
