import { Text } from "../../../graphics-common/Text";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = Readonly<{
  x: number;
  y: number;
  label: string;
  index: number;
  color: string;
}>;
/** A body's ringed dot and its label. */
export function BodyMarker({ x, y, label, index, color }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "OrbitalSystem",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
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
        x={x}
        y={y - style.bodyLabelOffset}
        fill={color}
        anchor="middle"
        fit={{
          slotId: `bodies.${index}.label`,
          fieldPath: ["bodies", index, "label"],
          width: 100,
          classicReference: { fontId: "arial", fontSize: 12, width: 100 },
        }}
      >
        {label}
      </Text>
    </>
  );
}
