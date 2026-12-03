import { Text } from "../../../graphics-common/Text";
import { getPosedOrbitalBodyLabelSlot } from "../../../presets/OrbitalSystem/getPosedOrbitalBodyLabelSlot";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { getFitFromSlot } from "../../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  textSlot: SingleLineTextSlot;
  x: number;
  y: number;
  label: string;
  color: string;
}>;
/** A body's ringed dot and its label. */
export function BodyMarker({ x, y, label, color, textSlot }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "OrbitalSystem",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const posed = getPosedOrbitalBodyLabelSlot(textSlot, { x, y });
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x, cy: y, r: style.bodyRadius }}
        profile={tokens.sketch.shape}
        fill={tokens.color.ground}
        stroke={color}
        strokeOpacity={style.bodyAlpha}
        strokeWidth={shapes.stroke(style.bodyStrokeWidth)}
      />
      <circle cx={x} cy={y} r={style.bodyCoreRadius} fill={color} />
      <Text
        role="data"
        fit={getFitFromSlot(posed)}
        x={posed.x}
        y={posed.y}
        fill={color}
        anchor="middle"
      >
        {label}
      </Text>
    </>
  );
}
