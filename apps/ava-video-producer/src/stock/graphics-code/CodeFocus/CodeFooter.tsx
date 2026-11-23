import { Text } from "../../graphics-common/Text";
import { getCodeFocusFooterSlot } from "../../presets/CodeFocus/getCodeFocusTextSlots";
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
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const slot = getCodeFocusFooterSlot({
    text: footer,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <SketchedShape
        shape={{ kind: "path", d: "M84 478 H876" }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={shapes.stroke(style.dividerWidth)}
      />
      <circle cx={107} cy={500} r={style.footerDotRadius} fill={accent} />
      <Text slotContext={slot} role="pill" x={slot.x} y={slot.y}>
        {footer}
      </Text>
    </>
  );
}
