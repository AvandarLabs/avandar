import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const X = 32;
const SCENE = {
  x: X,
  y: 26,
  bottom: 46,
  width: 700,
  fontSize: 12,
  maxLines: 3,
} as const;
const BASELINE = {
  x: X,
  y: 60,
  bottom: 87,
  width: 360,
  fontSize: 12,
  maxLines: 3,
} as const;
const COUNT_GAP = 10;

/** What this is, and the cohort everyone belongs to with its size. */
export function CohortTitles({
  input: { sceneLabel, copy, participants },
}: Readonly<Props>): ReactNode {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const { fontFamily, fontWeight, fontSize } = text.graphic.label;
  const baseline = useLabelInRoom({
    text: copy.baseline,
    fit: { slotId: "copy.baseline", fieldPath: ["copy", "baseline"] },
    ...BASELINE,
  });
  const width = baseline ? getPaintedWidthFromLayout(baseline) : 0;
  return (
    <>
      <LabelInRoom
        text={sceneLabel}
        fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
        {...SCENE}
      />
      <PaintedFitText fitted={baseline} />
      <MeasuredSvgText
        role="label"
        fit={{ slotId: "participants.count", fieldPath: ["participants"] }}
      >
        <text
          x={X + width + COUNT_GAP}
          y={BASELINE.y}
          fill={color.text}
          {...{ fontFamily, fontWeight, fontSize }}
        >
          {participants.length}
        </text>
      </MeasuredSvgText>
    </>
  );
}
