import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  width: number;
  fieldPath: ReadonlyArray<string | number>;
  container: TextFitContainer;
  envelopeTexts?: readonly string[];
};

/** Checks the current value and every other reading the reserve can show. */
export function ScheduleValue({
  fieldPath,
  container,
  envelopeTexts,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    item: "schedule-buffer",
    tokenPath: "text.graphic.data",
    role,
    y: 518,
    fontSize: 16,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: { slotId, fieldPath, container },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts },
  });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slotId} />
  );
}
