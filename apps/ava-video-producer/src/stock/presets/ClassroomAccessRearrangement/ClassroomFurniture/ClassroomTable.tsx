import { Motion } from "../../../../motion";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TABLE, TABLE_ANGLE } from "../classroomRoom.constants";
import type { ReactNode } from "react";

type Props = {
  /** Whether the table is turned toward the group at all. */
  isShared: boolean;
  /** How far that change is, from 0 to 1. */
  progress: number;
  accent: string;
};

/** The shapes of the activity: a triangle and a square. */
const SHAPES = "M-32 -10 L-14 16 L-50 16 Z M12 -12 H38 V14 H12 Z";

/**
 * The table of the activity. It turns toward the group and lights up as it
 * becomes the shared one, and otherwise keeps its angle and its quiet line.
 */
export function ClassroomTable({
  isShared,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const quietColor = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = useCappedStroke("default");
  const top = {
    x: -TABLE.width / 2,
    y: -TABLE.height / 2,
    width: TABLE.width,
    height: TABLE.height,
    rx: scales.corner(corner.panel),
    strokeWidth,
  };
  const shapes = {
    shape: { kind: "path", d: SHAPES },
    profile: sketch.shape,
    fill: "none",
    strokeWidth,
  } as const;
  const angle = Motion.mix({ t: progress, from: TABLE_ANGLE, to: 0 });
  return (
    <g
      data-shared-table={isShared}
      transform={`translate(${TABLE.x} ${TABLE.y}) rotate(${angle})`}
    >
      <SteadyRect {...top} fill={color.surface} stroke={quietColor} />
      <SteadyShape {...shapes} stroke={quietColor} />
      {progress > 0 ? (
        <g opacity={progress}>
          <SteadyRect {...top} fill="none" stroke={accent} />
          <SteadyShape {...shapes} stroke={color.positive} />
        </g>
      ) : null}
    </g>
  );
}
