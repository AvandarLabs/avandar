import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AperturePanel } from "./AperturePanel/AperturePanel";
import { DisclosureApertureFieldsLayer } from "./DisclosureApertureFieldsLayer/DisclosureApertureFieldsLayer";
import { DisclosureCopies } from "./DisclosureCopies";
import { DisclosureCopy } from "./DisclosureCopy";
import { getDisclosureApertureTextSlots } from "./getDisclosureApertureTextSlots/getDisclosureApertureTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DisclosureAperture.schema";
import type { ReactNode } from "react";

/** Complete authored disclosure policy and source content. */
export type Props = GraphicProps & { input: Input };
/**
 * The original document stays complete while only explicitly shared duplicates
 * leave.
 */
export function DisclosureAperture({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getDisclosureApertureTextSlots({ input, theme });
  const destinationX = input.direction === "left-to-right" ? 540 : 60;
  const documentRectProps = {
    y: 156,
    width: 360,
    height: 360,
    rx: scales.corner(tokens.corner.chip),
    fill: tokens.color.surface,
    stroke: tokens.color.line,
  };
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-disclosure-direction={input.direction}>
        <StockRect x={60} {...documentRectProps} />
        <StockRect x={540} {...documentRectProps} />
        <SketchedShape
          shape={{ kind: "path", d: `M${destinationX} 156 l180 42 l180 -42` }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.line}
        />
        <AperturePanel frame={frame} input={input} accent={accent} />
        <DisclosureApertureFieldsLayer
          input={input}
          frame={frame}
          accent={accent}
        />
        <DisclosureCopies input={input} frame={frame} accent={accent} />
        <DisclosureCopy input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
