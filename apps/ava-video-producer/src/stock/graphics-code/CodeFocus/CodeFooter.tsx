import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CODE_WINDOW_BOX } from "../CodeWindow.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  footer: string;
  accent: string;
}>;
const DIVIDER_Y = 478;

function useFooterFit(dividerStroke: number): TextFitHint {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const inset = shapes.stroke(theme.components.Panel.strokeWidth) / 2;
  const top = DIVIDER_Y + dividerStroke / 2;
  const { x, y, width, height } = CODE_WINDOW_BOX;
  return {
    slotId: "footer",
    fieldPath: ["footer"],
    width: 738,
    bounds: {
      x: x + inset,
      y: top,
      width: width - 2 * inset,
      height: y + height - inset - top,
    },
    container: {
      left: x,
      top: y,
      width,
      height,
      radius: shapes.corner(theme.components.CodeWindow.radius),
      stroke: inset,
    },
    classicReference: { fontId: "courier", fontSize: 13 },
  };
}

/** The divider, accent dot, and footer note at the bottom of the window. */
export function CodeFooter({ footer, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "CodeFocus",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const dividerStroke = shapes.stroke(style.dividerWidth);
  const fit = useFooterFit(dividerStroke);
  return (
    <>
      <SketchedShape
        shape={{ kind: "path", d: `M84 ${DIVIDER_Y} H876` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={dividerStroke}
      />
      <circle cx={107} cy={500} r={style.footerDotRadius} fill={accent} />
      <Text role="pill" x={122} y={505} fit={fit}>
        {footer}
      </Text>
    </>
  );
}
