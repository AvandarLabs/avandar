import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  role: ResolvedTypeStyle;
  count: number;
  writes: number;
};

/** Measures the initial and settled write counts before painting. */
export function RefreshWriteCountLabel({
  role,
  count,
  writes,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const fit = { slotId: "write-count", fieldPath: ["sourceRows"] };
  const slot = getWrappedSlotFromHint({
    item: collector?.item ?? "stock-graphic",
    role,
    tokenPath: "text.graphic.data",
    text: String(count),
    x: 755,
    y: 566,
    width: 145,
    fontSize: 16,
    maxLines: 1,
    anchor: "start",
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: fit,
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts: ["0", String(writes)] },
  });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={fit.slotId} />
  );
}
