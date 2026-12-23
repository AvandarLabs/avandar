import { useMemo } from "react";
import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSlotFromLabelPlace } from "./getSlotFromLabelPlace";
import type { LabelPlace } from "./contourCopy.constants";
import type { ReactNode } from "react";

type Props = {
  text: string;
  place: LabelPlace;
  /** Names the text across frames, as `<group>.<field>`. */
  slotId: string;
  /** The authored field, when the slot is not named after it. */
  fieldPath?: readonly string[];
};

/** One authored text, as large as its place allows and clear of the rest. */
export function ContourLabel({
  text,
  place,
  slotId,
  fieldPath,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const item = collector?.item ?? "contour-sediment-retention";
  const slot = useMemo(() => {
    return getSlotFromLabelPlace({
      text,
      place,
      slotId,
      fieldPath: fieldPath ?? slotId.split("."),
      role: data,
      item,
    });
  }, [text, place, slotId, fieldPath, data, item]);
  return <PaintedFitText fitted={measureSlotForPaint({ collector, slot })} />;
}
