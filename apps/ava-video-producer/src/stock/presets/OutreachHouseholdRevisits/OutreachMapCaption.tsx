import { OutreachCheckedLabel } from "./OutreachCheckedLabel";
import type { useOutreachHouseholdRevisitsPresentation } from "./useOutreachHouseholdRevisitsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useOutreachHouseholdRevisitsPresentation>,
  "input"
>;
/** Render the outreach map caption. */
export function OutreachMapCaption({ input }: Readonly<Props>): ReactNode {
  return (
    <OutreachCheckedLabel
      slotId="copy.map"
      text={input.copy.map}
      x={50}
      y={78}
      width={540}
      size={14}
      maxLines={3}
    />
  );
}
