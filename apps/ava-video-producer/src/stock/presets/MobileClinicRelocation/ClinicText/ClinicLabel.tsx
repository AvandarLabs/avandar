import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useClinicLabel } from "./useClinicLabel";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

type Props = { room: LabelRoom };

/** Words that stand right where their room starts. */
export function ClinicLabel({ room }: Readonly<Props>): ReactNode {
  return <PaintedFitText fitted={useClinicLabel(room)} />;
}
