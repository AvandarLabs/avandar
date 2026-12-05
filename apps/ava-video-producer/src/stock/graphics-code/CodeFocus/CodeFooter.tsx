import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = Readonly<{
  footer: string;
  accent: string;
}>;
/** The divider, accent dot, and footer note at the bottom of the window. */
export function CodeFooter({ footer, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "CodeFocus",
    props: {},
  });
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const inset = shapes.stroke(theme.components.Panel.strokeWidth) / 2;
  const top = 478 + shapes.stroke(style.dividerWidth) / 2;
  return (
    <>
      <SketchedShape
        shape={{ kind: "path", d: "M84 478 H876" }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={shapes.stroke(style.dividerWidth)}
      />
      <circle cx={107} cy={500} r={style.footerDotRadius} fill={accent} />
      <Text
        role="pill"
        x={122}
        y={505}
        fit={{
          slotId: "footer",
          fieldPath: ["footer"],
          width: 738,
          bounds: {
            x: 70 + inset,
            y: top,
            width: 820 - 2 * inset,
            height: 522 - inset - top,
          },
          classicReference: { fontId: "courier", fontSize: 13 },
        }}
      >
        {footer}
      </Text>
    </>
  );
}
