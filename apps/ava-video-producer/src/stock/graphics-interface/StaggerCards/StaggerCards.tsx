import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CardsFooter } from "./CardsFooter";
import { StaggerCard } from "./StaggerCard";
import { HEADING_SIZE } from "./StaggerCards.constants";
import type { Drawing, Props } from "./StaggerCards.types";
import type { ReactNode } from "react";

const ASSEMBLY_FIT = {
  slotId: "displayCopy.staggeredAssembly",
  fieldPath: ["displayCopy", "staggeredAssembly"],
} as const;
const HEADING_FIT = {
  slotId: "heading",
  fieldPath: ["heading"],
  width: 832,
  classicReference: { fontId: "arial", fontSize: 31, width: 832 },
} as const;

function useStaggerDrawing(props: Readonly<Props>): Drawing {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { stroke, alpha, sketch } = tokens;
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return {
    ...props,
    atomic,
    tokens,
    alpha,
    sketch,
    shapes,
    motion,
    hairline: shapes.stroke(stroke.hairline),
  };
}

/** Renders the authored card study for StockGraphic at a given frame. */
export function StaggerCards({
  input,
  ...graphic
}: Readonly<Props>): ReactNode {
  const drawing = useStaggerDrawing({ ...graphic, input });
  return (
    <g>
      <Eyebrow fit={ASSEMBLY_FIT}>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["stagger-cards"].staggeredAssembly,
        })}
      </Eyebrow>
      <Text role="title" x={64} y={111} size={HEADING_SIZE} fit={HEADING_FIT}>
        {input.heading}
      </Text>
      {input.cards.map((card, cardIndex) => {
        return (
          <StaggerCard key={card.label} {...{ ...drawing, card, cardIndex }} />
        );
      })}
      <CardsFooter />
    </g>
  );
}
