import { DetourCheckedLabel } from "../DetourCheckedLabel";
import type { ReactNode } from "react";

/** The case's name, centred under the resolution bracket. */
export function CaseLabel(): ReactNode {
  return <DetourCheckedLabel slotId="caseLabel" />;
}
