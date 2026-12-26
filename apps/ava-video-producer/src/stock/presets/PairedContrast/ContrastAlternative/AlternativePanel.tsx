import { FitText } from "../../../primitives/FitText/FitText";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getAlternativePanel,
  getAlternativePanelContainer,
} from "../getAlternativePanel";
import { type Props as ContrastAlternativeSharedProps } from "./ContrastAlternativeShared.types";
import type { ReactNode } from "react";

type Props = Omit<ContrastAlternativeSharedProps, "frame">;

/** One alternative's panel with its label at a fixed size. */
export function AlternativePanel({
  alternative,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const panel = getAlternativePanel(index, scales.corner(tokens.corner.panel));
  const label = {
    text: alternative.label,
    x: 224 + index * 512,
    y: 178,
    width: 312,
    fontSize: 20 as const,
    maxLines: 3,
  };
  return (
    <>
      <StockRect
        {...panel}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <g aria-label={alternative.label}>
        <FitText
          {...label}
          fit={{
            slotId: `alternatives.${index}.label`,
            fieldPath: ["alternatives", index, "label"],
            container: getAlternativePanelContainer(panel),
          }}
          breakLongWords
          normalizeWhitespace
          anchor="middle"
          color={index ? tokens.color.positive : accent}
        />
      </g>
    </>
  );
}
