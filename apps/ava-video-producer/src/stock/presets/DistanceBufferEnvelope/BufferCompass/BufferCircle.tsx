import { SketchedShape } from "../../../primitives/SketchedShape";
import { getSteadySketchProfile } from "../../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { StagePoint } from "../bufferLayout.constants";
import type { ReactNode } from "react";

type Props = {
  origin: StagePoint;
  /** On the stage. */
  radius: number;
  /** The share of the circle that is drawn. */
  sweep: number;
  stroke: string;
};

/** The circle draws on as one normalized path length. */
const DRAW_ON_LENGTH = 1;
/** Straight pieces of a circle drawn by hand. */
const NUM_PIECES = 48;

/** The drawn share of the circle as short straight pieces. */
function _getDrawnPieces({
  origin,
  radius,
  sweep,
}: Readonly<Omit<Props, "stroke">>): SketchShape {
  const numPieces = Math.ceil(sweep * NUM_PIECES);
  const points = Array.from({ length: numPieces + 1 }, (_, piece) => {
    const angle = Math.min(sweep, piece / NUM_PIECES) * Math.PI * 2;
    const x = origin.x + Math.cos(angle) * radius;
    return `${x} ${origin.y + Math.sin(angle) * radius}`;
  });
  return { kind: "path", d: `M ${points.join(" L ")}` };
}

/** The line that the end of the arm leaves behind. */
export function BufferCircle({
  origin,
  radius,
  sweep,
  stroke,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const strokeWidth = useCappedStroke("default");
  if (sweep === 0) {
    return null;
  }
  if (profile.roughness === 0) {
    return (
      <SketchedShape
        data-buffer-circle=""
        shape={{ kind: "circle", cx: origin.x, cy: origin.y, r: radius }}
        {...{ profile, stroke, strokeWidth }}
        fill="none"
        pathLength={DRAW_ON_LENGTH}
        strokeDasharray={DRAW_ON_LENGTH}
        strokeDashoffset={DRAW_ON_LENGTH * (1 - sweep)}
      />
    );
  }
  // A line by hand is many strokes, and each would restart a dash. It grows
  // piece by piece instead, as rough as the whole circle may be.
  return (
    <SketchedShape
      data-buffer-circle=""
      shape={_getDrawnPieces({ origin, radius, sweep })}
      profile={getSteadySketchProfile({
        shape: _getDrawnPieces({ origin, radius, sweep: 1 }),
        profile,
        paint: { stroke, strokeWidth, fill: "none" },
      })}
      {...{ stroke, strokeWidth }}
      fill="none"
    />
  );
}
