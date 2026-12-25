import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { FoodSymbol } from "./FoodSymbol/FoodSymbol";
import { LUNCH_PLACES } from "./lunchPlaces.constants";
import { ServingFrame } from "./ServingFrame";
import { usePlanName } from "./usePlanName";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  component: Input["plannedComponents"][number];
  index: number;
  /** Whether the slots of the trays show numbers in place of names. */
  isNumbered: boolean;
  isServing: boolean;
  type: RoomyType;
};

const { left, plan } = LUNCH_PLACES;
/** The parts of a row, from its left edge. */
const SYMBOL_X = 20;
const NUMBER = { x: 38, width: 14, maxLines: 1 };
const BASELINE = 69;
const BOTTOM = plan.y + plan.height - 2;
/** The height of the frame around a name on one line. */
const FRAME_HEIGHT = 34;

/**
 * One planned component. It has a frame while it is being served, also when
 * no tray gets any.
 */
export function PlanRow({
  accent,
  component,
  index,
  isNumbered,
  isServing,
  type,
}: Readonly<Props>): ReactNode {
  const { id, symbol } = component;
  const x = left + index * plan.step;
  const line = {
    y: BASELINE + type.drop,
    fontSize: type.fontSize,
    bottom: BOTTOM,
  };
  const name = usePlanName({ component, index, isNumbered, line, x });
  const rise = name ? getLastBaselineRise(name) : 0;
  const height = FRAME_HEIGHT + type.drop + rise;
  return (
    <g data-plan-key={id}>
      {isServing ? (
        <ServingFrame {...{ accent, height, x }} componentId={id} />
      ) : undefined}
      <g
        data-plan-symbol={id}
        transform={`translate(${x + SYMBOL_X} ${BASELINE - 5})`}
      >
        <FoodSymbol symbol={symbol} color={accent} />
      </g>
      {isNumbered ? (
        <LabelInRoom
          {...{ ...line, ...NUMBER, x: x + NUMBER.x }}
          text={String(index + 1)}
          fit={{
            slotId: `legend.${index}.index`,
            fieldPath: ["plannedComponents", index],
          }}
        />
      ) : undefined}
      <PaintedFitText fitted={name} />
    </g>
  );
}
