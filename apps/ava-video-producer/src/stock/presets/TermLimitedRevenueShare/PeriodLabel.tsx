import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { text: string; index: number; offset: { x: number; y: number } };

/** Measures the receipt-strip label on the canvas and paints it locally. */
export function PeriodLabel({
  text,
  index,
  offset,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const fieldPath = ["periods", index, "label"];
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    text,
    item: "term-limited-revenue-share",
    tokenPath: "text.graphic.data",
    role,
    x: offset.x,
    y: offset.y,
    width: 340,
    fontSize: 14,
    maxLines: 3,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const localSlot = { ...slot, x: 0, y: 0 };
  return (
    <g>
      {fitted.profile === "classic" ? (
        <ClassicFitText
          fitted={{ ...fitted, slot: localSlot }}
          color={role.color}
        />
      ) : (
        <GenericFitText
          fitted={{ ...fitted, slot: localSlot }}
          color={role.color}
          slotId={slotId}
        />
      )}
    </g>
  );
}
