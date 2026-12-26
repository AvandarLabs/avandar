import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getNumBreaks } from "./getNumBreaks";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

/** The shares of the theme's letter spacing that are tried, widest first. */
const SPACINGS = [0.75, 0.5, 0.25, 0];

/**
 * A name in a narrow column. `LabelInRoom` moves letters closer only while the
 * spaced name stays within its most lines, which a column this narrow may not
 * hold. Here the letters move closer until it does, and as far as it takes to
 * break the fewest words.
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
    return getSlotWithRoomForSpacing({
      slot: getRoomyLabelSlot({ ...props, role, item }),
      bottom,
    });
  });
  const breaks = slots.map((spaced) => {
    const layout = getTextFitInsideOwnBounds(spaced);
    return layout.ok ? getNumBreaks(layout.value) : Infinity;
  });
  const slot = slots[breaks.indexOf(Math.min(...breaks))];
  const role = getTypeStyleWithRoom({ slot, bottom });
  return (
    <PaintedFitText
      fitted={measureSlotForPaint({ collector, slot: { ...slot, role } })}
    />
  );
}
