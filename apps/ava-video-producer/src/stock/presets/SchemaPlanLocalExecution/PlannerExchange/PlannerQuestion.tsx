import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLAN_CARDS } from "../planLayout.constants";
import { PlannerCardLabel } from "./PlannerCardLabel";
import { usePlannerCard } from "./usePlannerCard";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "columns" | "request"> & {
  pose: { x: number; y: number };
};

const QUESTION = { x: 12, y: 22, bottom: 104, width: 256, maxLines: 5 };
const COLUMN = { y: 120, bottom: 180, width: 122, maxLines: 4 };

/** The names of the columns, side by side under the question. */
function _getColumnRooms({ category, measure }: Readonly<Input["columns"]>) {
  return [
    { ...COLUMN, x: 12, text: category, field: "category" },
    { ...COLUMN, x: 146, text: measure, field: "measure" },
  ];
}

/** The question with the names of the columns, and nothing from the rows. */
export function PlannerQuestion({
  columns,
  request: { question },
  pose,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const fill = useCopyFill();
  const card = usePlannerCard({ pose, ...PLAN_CARDS.question });
  const { container } = card;
  const questionRoom = { ...QUESTION, text: question };
  const columnRooms = _getColumnRooms(columns);
  const questionType = useRoomyType({ step: "xs", rooms: [questionRoom] });
  const columnType = useRoomyType({ step: "xs", rooms: columnRooms });
  return (
    <g data-outbound="true" transform={`translate(${pose.x} ${pose.y})`}>
      <SteadyRect
        {...{ x: 0, y: 0, fill }}
        {...card.outline}
        stroke={color.highlight}
      />
      <PlannerCardLabel
        {...{ room: questionRoom, pose, type: questionType, card: "copy" }}
        fit={{
          slotId: "outbound.request.question",
          fieldPath: ["request", "question"],
          container,
        }}
      />
      {columnRooms.map(({ field, ...room }) => {
        return (
          <PlannerCardLabel
            key={field}
            {...{ room, pose, type: columnType, card: "copy" }}
            fit={{
              slotId: `outbound.columns.${field}`,
              fieldPath: ["columns", field],
              container,
            }}
          />
        );
      })}
    </g>
  );
}
