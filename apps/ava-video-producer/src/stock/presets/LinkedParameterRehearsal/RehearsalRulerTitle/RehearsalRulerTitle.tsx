import { RehearsalCheckedLabel } from "../RehearsalCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/** Renders the ruler title slot with checked geometry. */
export function RehearsalRulerTitle({ slotId }: Readonly<Props>): ReactNode {
  return <RehearsalCheckedLabel slotId={slotId} />;
}
