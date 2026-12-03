import { ChosenServiceAccessCheckedLabel } from "../ChosenServiceAccessCheckedLabel";
import type { ReactNode } from "react";

/** Renders the participant label with authored geometry. */
export function ChosenServiceAccessParticipantLabel(): ReactNode {
  return <ChosenServiceAccessCheckedLabel slotId="labels.participant" />;
}
