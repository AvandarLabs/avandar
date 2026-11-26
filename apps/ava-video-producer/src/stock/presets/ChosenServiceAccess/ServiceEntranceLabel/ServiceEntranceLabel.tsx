import { ChosenServiceAccessCheckedLabel } from "../ChosenServiceAccessCheckedLabel";
import type { ReactNode } from "react";

type Props = { index: number };

/** Displays the service label above its door. */
export function ServiceEntranceLabel({ index }: Readonly<Props>): ReactNode {
  return <ChosenServiceAccessCheckedLabel slotId={`services.${index}.label`} />;
}
