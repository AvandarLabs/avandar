import { Check } from "../../graphics-common/Check";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  y: number;
  color: string;
  showCheck: boolean;
};
/**
 * The ring on the centre line where a completed mapping connects, with an
 * optional check. Callers render it only once the row is complete, so a
 * hidden check still leaves the completed ring standing.
 */
export function MatchRing({ y, color, showCheck }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SchemaMapping",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const x = GRAPHIC_WIDTH / 2;
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x, cy: y, r: style.ringRadius }}
        profile={tokens.sketch.shape}
        fill={tokens.color.ground}
        stroke={color}
        strokeOpacity={style.ringAlpha}
        strokeWidth={shapes.stroke(style.ringStrokeWidth)}
      />
      {showCheck ? (
        <Check x={x} y={y} color={color} size={style.checkSize} />
      ) : null}
    </>
  );
}
