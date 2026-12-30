import { Check } from "../../../graphics-common/Check";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ICON_Y } from "./PipelineStage.constants";
import type { ReactNode } from "react";

type Props = Readonly<{
  x: number;
  accent: string;
  isComplete: boolean;
}>;
/** The stage's disc, with a dot until the stage commits and a check after. */
export function StageIcon({ x, accent, isComplete }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DataPipeline",
    props: {},
  });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x, cy: ICON_Y, r: style.iconRadius }}
        profile={sketch.shape}
        fill={accent}
        fillOpacity={shapes.wash(style.iconFillAlpha)}
        stroke={accent}
        strokeOpacity={style.iconStrokeAlpha}
        strokeWidth={shapes.stroke(style.iconStrokeWidth)}
      />
      {isComplete ? (
        <g data-stage-check="true">
          <Check x={x} y={ICON_Y} color={accent} size={style.checkSize} />
        </g>
      ) : (
        <circle cx={x} cy={ICON_Y} r={style.dotRadius} fill={accent} />
      )}
    </>
  );
}
