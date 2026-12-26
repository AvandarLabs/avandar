import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import {
  getBriefLineRoom,
  getSheetBounds,
  LINE_SIZE,
  LINE_X,
  SHEET,
} from "./briefGeometryHelpers";
import { getEnvelopeTextSlot } from "./getEnvelopeTextSlot";
import {
  getLetterBoxesFromLayout,
  type LetterBox,
} from "./getLetterBoxesFromLayout";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./SealedHandoff.schema";

/** Every letter of the brief on the sheet that lies inside the envelope. */
export function getBriefLetters({
  brief,
  role,
}: Readonly<{
  brief: Input["brief"];
  role: Readonly<ResolvedTypeStyle>;
}>): LetterBox[] {
  return brief.flatMap(({ line }, index) => {
    const room = getBriefLineRoom({ index, sheetY: SHEET.y });
    const fitted = getTextFitInsideOwnBounds(
      getEnvelopeTextSlot({
        role,
        text: line,
        slotId: `brief.${index}.line`,
        fieldPath: ["brief", index, "line"],
        x: LINE_X,
        ...room,
        fittedSize: LINE_SIZE,
        bounds: getSheetBounds(SHEET.y),
      }),
    );
    // A text that does not fit is reported where it is painted.
    return fitted.ok ? getLetterBoxesFromLayout(fitted.value) : [];
  });
}
