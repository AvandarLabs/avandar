import { SketchedShape } from "../../../primitives/SketchedShape";
import { getSteadySketchProfile } from "../../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedSketchProfile } from "../../../../videoTheme/videoTheme.types";
import type { BallotRect } from "../ballotScene/getTallyPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  /** The ballot's ID, for the markup. */
  id: string;
  rect: BallotRect;
  stroke: string;
  strokeWidth: number;
  /** Canvas between two papers that their outlines may share. */
  outlineRoom: number;
  rx: number;
};

/** How far `getSteadySketchProfile` lets a line stray from its edge. */
const STEADY_STRAY = 1.5;

/** An outline whose own edge lies on the paper's, before it wobbles. */
function _getSketchedOutline({
  rect: { x, y, width, height },
  profile,
  stroke,
  strokeWidth,
  outlineRoom,
}: Readonly<
  Omit<Props, "id" | "rx"> & { profile: ResolvedSketchProfile }
>): Parameters<typeof SketchedShape>[0] {
  const shape = {
    kind: "rect",
    x: x + strokeWidth / 2,
    y: y + strokeWidth / 2,
    width: width - strokeWidth,
    height: height - strokeWidth,
  } as const;
  const paint = { stroke, strokeWidth, fill: "none" };
  const steady = getSteadySketchProfile({ shape, profile, paint });
  // A line strays in proportion to its roughness.
  const share = Math.min(1, outlineRoom / 2 / STEADY_STRAY);
  return {
    ...paint,
    shape,
    profile: { ...steady, roughness: steady.roughness * share },
  };
}

/**
 * The sheet of a counted ballot. Papers of a full lane lie one unit apart, so
 * its outline keeps to its own half of the canvas between two papers, however
 * thick or hand-drawn the theme's lines are.
 */
export function PaperSheet({ id, ...props }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { rect, stroke, strokeWidth, rx } = props;
  const { surface: fill } = tokens.color;
  const profile = tokens.sketch.box;
  if (profile.roughness === 0) {
    return (
      <StockRect
        data-paper={id}
        {...rect}
        {...{ rx, fill, stroke, strokeWidth }}
      />
    );
  }
  return (
    <g data-paper={id} data-rough-box={profile.roughness}>
      <rect {...rect} fill={fill} />
      <SketchedShape {..._getSketchedOutline({ ...props, profile })} />
    </g>
  );
}
