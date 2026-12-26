import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

/** The shares of the theme's letter spacing that are tried, widest first. */
const SPACINGS = [0.75, 0.5, 0.25, 0];

/**
 * A name in a narrow column. `LabelInRoom` moves letters closer only while the
 * spaced name stays within its most lines, which a column this narrow may not
 * hold. Here the letters move closer until it does.
 */
export function ColumnName(props: Readonly<LabelRoom>): ReactNode {
  const { bottom } = props;
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { letterSpacing = 0 } = data;
  const roles = [
    data,
    ...SPACINGS.map((share) => {
      return { ...data, letterSpacing: share * letterSpacing };
    }),
  ];
  const item = collector?.item ?? "stock-graphic";
  const slots = roles.map((role) => {
    return getRoomyLabelSlot({ ...props, role, item });
  });
  const asked =
    slots.find((slot) => {
      return getTextFitInsideOwnBounds(slot).ok;
    }) ?? slots[0];
  const slot = getSlotWithRoomForSpacing({ slot: asked, bottom });
  const role = getTypeStyleWithRoom({ slot, bottom });
  return (
    <PaintedFitText
      fitted={measureSlotForPaint({ collector, slot: { ...slot, role } })}
    />
  );
}
