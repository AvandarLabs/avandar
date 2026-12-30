import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { getTypeStyleWithRoom } from "./getTypeStyleWithRoom";
import { getTransferTextSlot } from "./transferTextBoxHelpers";
import { useTransferTextRole } from "./useTransferTextRole";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { TextBox } from "./transferTextBoxHelpers";
import type { ReactNode } from "react";

type Props = {
  text: string;
  box: TextBox;
  /** Where the next thing under the text begins. */
  bottom: number;
  /** Names the authored field, and what the text must stay inside. */
  fit: TextFitHint;
};

/** One name, ID or caption of the transfer, set in its column. */
export function TransferText({
  text,
  box,
  bottom,
  fit,
}: Readonly<Props>): ReactNode {
  const themeRole = useTransferTextRole();
  const collector = useTextFitCollector();
  const role = getTypeStyleWithRoom({ text, role: themeRole, box, bottom });
  const slot = getTransferTextSlot({ text, role, box, hint: fit });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedFitText fitted={fitted} />;
}
