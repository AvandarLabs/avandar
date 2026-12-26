import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { NOTES_CUE } from "../ledgerSchedule";
import {
  methodMessages,
  reviewMessages,
} from "../ProseMeasurementLedger.controls";
import { LedgerNote } from "./LedgerNote";
import { getNoteRoom, NOTE } from "./ledgerNotes.constants";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  /** Where the row of fields ends. */
  rowBottom: number;
};

/** How the row was made and whether a person has checked it. */
export function LedgerNotes({
  input,
  frame,
  accent,
  rowBottom,
}: Readonly<Props>): ReactNode {
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const y = rowBottom + NOTE.below;
  const method = methodMessages[input.method].message;
  const review = reviewMessages[input.reviewState].message;
  const { fontSize } = useRoomyType({
    step: "xs",
    rooms: [method, review].map((text) => {
      return { ...getNoteRoom(y), text };
    }),
  });
  const look = { y, stroke, fontSize };
  return frame < NOTES_CUE ? null : (
    <>
      <LedgerNote {...look} note="method" text={method} />
      <LedgerNote {...look} note="reviewState" text={review} />
    </>
  );
}
