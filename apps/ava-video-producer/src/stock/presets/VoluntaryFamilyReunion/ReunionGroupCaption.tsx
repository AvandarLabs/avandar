import { ReunionCheckedLabel } from "./ReunionCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
};

/** Renders the reunion group caption in authored paint order. */
export function ReunionGroupCaption(options: Readonly<Props>): ReactNode {
  return <ReunionCheckedLabel slotId={`groups.${options.groupIndex}.label`} />;
}
