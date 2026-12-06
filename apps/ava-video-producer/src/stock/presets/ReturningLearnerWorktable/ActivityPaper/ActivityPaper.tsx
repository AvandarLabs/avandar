import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ActivityGlyph } from "./ActivityGlyph";
import { ActivityPaperNumber } from "./ActivityPaperNumber";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = {
  activity: Input["returnActivities"][number];
  index: number;
  x: number;
  accent: string;
};
/** Draws the ActivityPaper group with fixed authored geometry. */
export function ActivityPaper({
  activity,
  index,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <g
        data-activity-object={activity.id}
        data-new-activity={activity.kind === "new" ? true : undefined}
        transform={`translate(${x} 365)`}
      >
        <StockRect
          x={-22}
          y={-23}
          width={44}
          height={46}
          rx={scales.corner(3)}
          fill={tokens.color.surface}
          stroke={
            activity.kind === "review"
              ? tokens.color.accentAlt
              : tokens.color.highlight
          }
        />
        <ActivityGlyph isReview={activity.kind === "review"} accent={accent} />
        <ActivityPaperNumber {...{ index, x }} radius={scales.corner(3)} />
      </g>
    </>
  );
}
