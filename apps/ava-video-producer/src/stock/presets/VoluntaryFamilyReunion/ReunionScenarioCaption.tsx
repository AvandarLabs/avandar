import { ReunionCheckedLabel } from "./ReunionCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  caption?: string;
};

/** Renders the reunion scenario caption in authored paint order. */
export function ReunionScenarioCaption({
  caption,
}: Readonly<Props> = {}): ReactNode {
  return <ReunionCheckedLabel slotId="scenarioCaption" text={caption} />;
}
