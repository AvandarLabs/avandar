import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  BRACKET,
  getBarWidth,
  KEY_COLUMN,
  LANES,
  RIGHT_EDGE,
} from "./chargePlaceHelpers";
import { DifferenceBracket } from "./DifferenceBracket";
import { getAmountText } from "./getAmountText";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ChargeComparison } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; comparison: ChargeComparison; minor: number };

/** The usual width of a digit, as a part of the type size. */
const DIGIT = 0.6;
/** Between the words and the number they name. */
const GAP = 14;

/** Where a number starts that stands under the middle of its bracket. */
function useNumberX({
  text,
  comparison: { billed, reference, domain },
}: Readonly<{ text: string; comparison: ChargeComparison }>): number {
  const width =
    text.length * DIGIT * GraphicThemeHooks.useGraphicFontSize("md");
  const middle =
    LANES.zeroX + getBarWidth({ total: (billed + reference) / 2, domain });
  return Math.min(middle - width / 2, RIGHT_EDGE - width * 1.2);
}

/** The billed amount minus the reference, with its sign and its bracket. */
export function SignedDifference({
  input,
  comparison,
  minor,
}: Readonly<Props>): ReactNode {
  const text = getAmountText({ minor, money: input.money, isSigned: true });
  const x = useNumberX({ text, comparison });
  const line = { y: BRACKET.wordsY, bottom: BRACKET.wordsY + 24 };
  const number = { ...line, text, width: RIGHT_EDGE - x, maxLines: 1 };
  const words = {
    ...line,
    text: input.copy.difference,
    width: x - GAP - KEY_COLUMN.x,
    maxLines: 2,
  };
  const numberType = useFittingType({ step: "md", rooms: [number] });
  const wordsType = useFittingType({ step: "xs", rooms: [words] });
  return (
    <g data-difference-minor={minor}>
      {minor === 0 ? null : (
        <DifferenceBracket comparison={comparison} focus={input.focus} />
      )}
      <RoomyLabel
        {...{ ...number, x, type: numberType }}
        fit={{ slotId: "comparison.difference", fieldPath: ["money"] }}
      />
      <PlacedLabel
        {...{ ...words, x: x - GAP, type: wordsType }}
        anchor="end"
        middle={BRACKET.wordsY}
        fit={{ slotId: "copy.difference", fieldPath: ["copy", "difference"] }}
      />
    </g>
  );
}
