import { PaintedFitText } from "../FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "./useLabelInRoom";
import type { LabelRoom } from "./getRoomyLabelSlot";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  /** The data text role's colour by default. */
  color?: string;
};

/**
 * A wrapped label in the theme's data type that never runs into what stands
 * under it. A theme may set any line height, so a label on several lines can
 * need more room than there is. It keeps the theme's line height as long as
 * the whole label fits above `bottom`. Otherwise its lines move together, only
 * as far as it takes to fit. Letters that the theme sets apart stay in the
 * column in the same way: words move to the next line, and only where that
 * one has no room do the letters move closer. Use it for labels that stand over
 * something, for example a name over its figure. `LabelSlots` suits labels
 * with free space below.
 */
export function LabelInRoom({ color, ...room }: Readonly<Props>): ReactNode {
  return <PaintedFitText fitted={useLabelInRoom(room)} color={color} />;
}
