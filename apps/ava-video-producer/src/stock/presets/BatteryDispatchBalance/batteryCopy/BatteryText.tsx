import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getBatteryTextLayout,
  type BatteryTextBox,
} from "./getBatteryTextLayout";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { box: BatteryTextBox; fit: TextFitHint };

/** One authored text, whole and clear of whatever stands around its place. */
export function BatteryText({ box, fit }: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { baseline, lineHeight } = getBatteryTextLayout({ box, role });
  const slot = getWrappedSlotFromHint({
    ...box,
    y: baseline,
    hint: fit,
    item: collector?.item ?? "battery-dispatch-balance",
    tokenPath: "text.graphic.data",
    role: { ...role, lineHeight },
    normalizeWhitespace: true,
    breakLongWords: true,
  });
  return <PaintedFitText fitted={measureSlotForPaint({ collector, slot })} />;
}
