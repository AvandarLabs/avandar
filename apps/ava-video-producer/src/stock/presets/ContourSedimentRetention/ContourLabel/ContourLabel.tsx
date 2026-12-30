import { useMemo } from "react";
import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSlotFromLabelPlace } from "./getSlotFromLabelPlace";
import type { LabelPlace } from "./contourCopy.constants";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** The other texts of its row, to share one size with them. */
  peers?: readonly string[];
  place: LabelPlace;
  /** Names the text across frames, as `<group>.<field>`. */
  slotId: string;
  /** The authored field, when the slot is not named after it. */
  fieldPath?: readonly string[];
};

const NO_PEERS: readonly string[] = [];

/** One authored text, as large as its place allows and clear of the rest. */
export function ContourLabel({
  text,
  peers = NO_PEERS,
  place,
  slotId,
  fieldPath,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(place.step);
  const collector = useTextFitCollector();
  const item = collector?.item ?? "contour-sediment-retention";
  const slot = useMemo(() => {
    return getSlotFromLabelPlace({
      text,
      peers,
      place,
      themeSize,
      slotId,
      fieldPath: fieldPath ?? slotId.split("."),
      role: data,
      item,
    });
  }, [text, peers, place, themeSize, slotId, fieldPath, data, item]);
  return <PaintedFitText fitted={measureSlotForPaint({ collector, slot })} />;
}
