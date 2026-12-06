import { Panel } from "../graphics-common/Panel";
import { Text } from "../graphics-common/Text";
import { SketchedShape } from "../primitives/SketchedShape";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CODE_WINDOW_BOX } from "./CodeWindow.constants";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  title: string;
  titleSlot?: SingleLineTextSlot;
  children: ReactNode;
};
const DOT_COUNT = 3;
const DOT_SPACING = 20;
/**
 * Shared terminal/editor frame. Exclusive to this directory's preset
 * components.
 */
export function CodeWindow({
  title,
  children,
  titleSlot,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "CodeWindow",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <Panel {...CODE_WINDOW_BOX} radius={style.radius}>
      <SketchedShape
        shape={{ kind: "path", d: "M70 164 H890" }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={shapes.stroke(style.dividerWidth)}
      />
      {Array.from({ length: DOT_COUNT }, (_, i) => {
        return (
          <circle
            key={i}
            cx={95 + i * DOT_SPACING}
            cy={138}
            r={style.dotRadius}
            fill={color.inactive}
            fillOpacity={style.dotAlpha}
          />
        );
      })}
      <Text
        slotContext={titleSlot}
        role="footnote"
        x={titleSlot?.x ?? 480}
        y={titleSlot?.y ?? 144}
        anchor="middle"
      >
        {title}
      </Text>
      {children}
    </Panel>
  );
}
