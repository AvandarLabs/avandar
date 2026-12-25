import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RETURN_PLACES } from "../returnPlaces.constants";
import { CarryingLearner } from "./CarryingLearner";
import { WorkSheet } from "./WorkSheet";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReturnScene } from "../useReturnScene";
import type { ReturnType } from "../useReturnType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  input: Input;
  type: ReturnType;
  way: ReturnScene["way"];
};

const { learner, sheet } = RETURN_PLACES;
/** The board that the sheets stand on. */
const BOARD = { below: 3, overhang: 8 };

/** The learner with the sheets of earlier work. They only move together. */
export function ReturningGroup({
  accent,
  input: { people, priorWork },
  type,
  way,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const boardWidth = useCappedStroke("default");
  const [x, y] = [learner.x + way.x, learner.y + way.y];
  const boardLeft = sheet.x - sheet.width / 2 - BOARD.overhang + way.x;
  const boardRight =
    sheet.x +
    (priorWork.length - 1) * sheet.step +
    sheet.width / 2 +
    BOARD.overhang +
    way.x;
  const boardY = sheet.y + sheet.height / 2 + BOARD.below + way.y;
  return (
    <>
      <CarryingLearner
        {...{ accent, x, y }}
        name={people.learner}
        type={type.label}
      />
      <SteadyShape
        shape={{ kind: "path", d: `M${boardLeft} ${boardY} H${boardRight}` }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={boardWidth}
      />
      {priorWork.map((work, index) => {
        return (
          <WorkSheet
            key={work.id}
            {...{ accent, index, work }}
            type={type.number}
            x={sheet.x + index * sheet.step + way.x}
            y={sheet.y + way.y}
          />
        );
      })}
    </>
  );
}
