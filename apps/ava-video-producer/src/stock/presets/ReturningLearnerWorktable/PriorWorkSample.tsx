import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneText } from "./SceneText";
import type { Input } from "./ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = {
  work: Input["priorWork"][number];
  index: number;
  offset: number;
  accent: string;
};
const MARKS: { drawing: string; writing: string; "number-work": string } = {
  drawing: "M-12 5 L0 -13 L12 5 Z M-7 10 H7",
  writing: "M-12 -13 H12 M-12 -5 H7 M-12 3 H12 M-12 11 H2",
  "number-work": "M-12 -12 V-2 M-6 -12 V-2 M4 -7 H14 M9 -12 V-2 M-12 7 H14",
};
/** Stable original marks travel with their numbered portfolio sample. */
export function PriorWorkSample({
  work,
  index,
  offset,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const x = 280 + index * 50 + offset;
  return (
    <g data-work-id={work.id} transform={`translate(${x} 260)`}>
      <StockRect
        x={-20}
        y={-26}
        width={40}
        height={52}
        rx={scales.corner(2)}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <g data-work-marks={work.id}>
        <SketchedShape
          shape={{ kind: "path", d: MARKS[work.form] }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.outline)}
        />
      </g>
      <SceneText
        text={String(index + 1)}
        fieldPath={["priorWork", index]}
        slotId={`priorWork.${index}.sampleNumber`}
        canvasOffset={{ x, y: 260 }}
        anchor="middle"
        slot={[0, -34, 40, 12, 1]}
      />
    </g>
  );
}
