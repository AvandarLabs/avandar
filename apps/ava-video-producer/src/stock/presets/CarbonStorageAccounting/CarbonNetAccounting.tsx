import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CarbonNetAccountingNetLabel } from "./CarbonNetAccountingNetLabel/CarbonNetAccountingNetLabel";
import { CarbonNetOperator } from "./CarbonNetOperator";
import { CarbonNetQuantities } from "./CarbonNetQuantities/CarbonNetQuantities";
import type { Input } from "./CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; retained: number; emissions: number };
const UNIT_FIT = {
  slotId: "copy.accountingUnit",
  fieldPath: ["copy", "accountingUnit"],
};
/** Exact retained-minus-operating subtraction preserves every result sign. */
export function CarbonNetAccounting(props: Readonly<Props>): ReactNode {
  const { input, retained, emissions } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = scales.stroke(tokens.stroke.default);
  const inset = strokeWidth / 2;
  const bounds = {
    x: 535 + inset,
    y: 490,
    width: 390 - strokeWidth,
    height: 60 - inset,
  };
  return (
    <g data-net={retained - emissions}>
      <CarbonNetAccountingNetLabel input={input} />
      <SketchedShape
        shape={{ kind: "path", d: "M535 490 V550 H925 V490" }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      <CarbonNetQuantities
        retained={retained}
        emissions={emissions}
        bounds={bounds}
      />
      <CarbonNetOperator tokens={tokens} bounds={bounds} operator="−" />
      <CarbonNetOperator tokens={tokens} bounds={bounds} operator="=" />
      <FitText
        text={input.copy.accountingUnit}
        fit={UNIT_FIT}
        x={540}
        y={568}
        width={380}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
