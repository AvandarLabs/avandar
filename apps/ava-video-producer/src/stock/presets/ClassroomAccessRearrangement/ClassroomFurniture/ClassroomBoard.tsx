import { Motion } from "../../../../motion";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOARD } from "../classroomRoom.constants";
import { ClassroomBoardText } from "./ClassroomBoardText";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** Whether the board changes to large print at all. */
  hasLargePrint: boolean;
  /** How far that change is, from 0 to 1. */
  progress: number;
  accent: string;
};

/**
 * The board on the wall. It stays in the background of the crowded room, and
 * gets a heavier line as its words turn into large print.
 */
export function ClassroomBoard({
  text,
  hasLargePrint,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = useCappedStroke("hairline");
  const emphasis = useCappedStroke("emphasis");
  const radius = scales.corner(corner.cell);
  const strokeWidth = Motion.mix({ t: progress, from: hairline, to: emphasis });
  return (
    <g data-board-adaptation={hasLargePrint}>
      <SteadyRect
        {...BOARD}
        rx={radius}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={hairline}
      />
      {progress > 0 ? (
        <SteadyRect
          {...{ ...BOARD, strokeWidth }}
          rx={radius}
          fill="none"
          stroke={accent}
          opacity={progress}
        />
      ) : null}
      <ClassroomBoardText
        {...{ text, hasLargePrint, progress }}
        container={{
          left: BOARD.x,
          top: BOARD.y,
          width: BOARD.width,
          height: BOARD.height,
          radius,
          stroke: strokeWidth / 2,
        }}
      />
    </g>
  );
}
