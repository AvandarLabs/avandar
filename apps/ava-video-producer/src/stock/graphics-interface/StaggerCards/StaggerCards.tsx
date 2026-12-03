import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { useChartTextSlots } from "../../graphics-charts/useChartTextSlots";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getStaggerCardsTextSlots } from "../../presets/StaggerCards/getStaggerCardsTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CardsFooter } from "./CardsFooter";
import { StaggerCard } from "./StaggerCard";
import type { Props } from "./StaggerCards.types";
import type { ReactNode } from "react";

/** Renders the authored card study for StockGraphic at a given frame. */
export function StaggerCards(props: Readonly<Props>): ReactNode {
  const { atomic, textSlots } = useChartTextSlots(
    props.input,
    getStaggerCardsTextSlots,
  );
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { stroke, alpha, sketch } = tokens;
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const drawing = {
    ...props,
    atomic,
    textSlots,
    tokens,
    alpha,
    sketch,
    shapes,
    motion,
    hairline: shapes.stroke(stroke.hairline),
  };
  return (
    <g>
      <Eyebrow
        slotContext={getChartSlot(textSlots, "displayCopy.staggeredAssembly")}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["stagger-cards"].staggeredAssembly,
        })}
      </Eyebrow>
      <ChartText slot={getChartSlot(textSlots, "heading")} role="title">
        {props.input.heading}
      </ChartText>
      {props.input.cards.map((card, cardIndex) => {
        return (
          <StaggerCard key={card.label} {...{ ...drawing, card, cardIndex }} />
        );
      })}
      <CardsFooter textSlots={textSlots} />
    </g>
  );
}
