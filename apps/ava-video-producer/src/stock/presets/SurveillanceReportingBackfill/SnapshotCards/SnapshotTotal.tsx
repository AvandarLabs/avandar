import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../backfillPlaces.constants";
import { FigureLabel } from "../FigureLabel";
import { FIGURE_HEIGHT, getFigureSize } from "../getFigureSize";
import type { CardLayout } from "./getCardLayoutFromWords";
import type { ReactNode } from "react";

type Props = {
  id: "earlier" | "revised";
  layout: CardLayout;
  total: number;
};

/** How many reports a snapshot holds, at the right end of its card. */
export function SnapshotTotal({
  id,
  layout: { middle },
  total,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("28");
  const { width, padding, figureWidth } = CARD;
  const fontSize = getFigureSize({
    ...{ role, themeSize, width: figureWidth },
    text: String(total),
  });
  return (
    <FigureLabel
      value={total}
      x={CARD.x[id] + width - padding - figureWidth / 2}
      y={middle + (FIGURE_HEIGHT * fontSize) / 2}
      {...{ width: figureWidth, fontSize, color: useCardInk("surface") }}
      fit={{ slotId: `${id}Count`, fieldPath: ["records"] }}
    />
  );
}
