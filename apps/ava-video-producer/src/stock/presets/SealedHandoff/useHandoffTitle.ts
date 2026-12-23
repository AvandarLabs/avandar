import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import {
  getBriefLineRoom,
  getSheetBounds,
  LINE_SIZE,
  LINE_X,
  SHEET,
} from "./briefGeometry";
import { isClearOfFlaps } from "./envelopeGeometry";
import { useEnvelopeTextSlot } from "./useEnvelopeTextSlot";
import type { Input } from "./SealedHandoff.schema";
import type { HandoffPhases } from "./useHandoffPhases";

/** What the envelope has come to. Each one names a title of the input. */
export type HandoffTitle = "contents" | "covered" | "received" | "opened";

/** The place the brief's letters take on the sheet inside the envelope. */
function useBriefColumn({ brief }: Readonly<Input>): {
  left: number;
  top: number;
  bottom: number;
} {
  const index = brief.length - 1;
  const room = getBriefLineRoom({ index, sheetY: SHEET.y });
  const slot = useEnvelopeTextSlot({
    text: brief[index].line,
    slotId: `brief.${index}.line`,
    fieldPath: ["brief", index, "line"],
    x: LINE_X,
    ...room,
    fittedSize: LINE_SIZE,
    bounds: getSheetBounds(SHEET.y),
  });
  const fitted = getTextFitInsideOwnBounds(slot);
  const first = getBriefLineRoom({ index: 0, sheetY: SHEET.y });
  if (!fitted.ok) {
    return { left: LINE_X, top: first.y - LINE_SIZE, bottom: room.bottom };
  }
  const { above, below } = getLetterReachFromLayout(fitted.value);
  return {
    left: LINE_X,
    top: first.y - above,
    bottom: room.y + getLastBaselineRise(fitted.value) + below,
  };
}

/**
 * Names the furthest thing the envelope has come to on a frame. It is received
 * once it lies on the tray, and opened once a recipient can read every line.
 */
export function useHandoffTitle({
  phases: { folds, isClosed, travel },
  input,
}: Readonly<{ phases: HandoffPhases; input: Input }>): HandoffTitle {
  const column = useBriefColumn(input);
  if (travel === 1) {
    return isClearOfFlaps({ folds, column }) ? "opened" : "received";
  }
  return isClosed ? "covered" : "contents";
}
