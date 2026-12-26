import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { useLabelStacks } from "../../primitives/useLabelStacks/useLabelStacks";
import type { Input } from "./EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

type Label = {
  path: [keyof Input, string];
  text: string;
  x: number;
  y: number;
  width: number;
  bottom: number;
};

const MAX_LINES = 3;
/** The column beside the map, under the globe. */
const TEAM = { x: 32, y: 270, width: 186, bottom: 400 };

/** What was measured and when, and the name of the map. */
function _getLabels({ metric, copy }: Readonly<Input>): Label[] {
  const top = { y: 24, bottom: 46 };
  return [
    {
      path: ["metric", "label"],
      text: metric.label,
      x: 32,
      width: 300,
      ...top,
    },
    { path: ["metric", "unit"], text: metric.unit, x: 350, width: 150, ...top },
    {
      path: ["metric", "periodLabel"],
      text: metric.periodLabel,
      x: 520,
      width: 408,
      ...top,
    },
    {
      path: ["copy", "disclaimer"],
      text: copy.disclaimer,
      x: 32,
      width: 896,
      y: 62,
      bottom: 70,
    },
    {
      path: ["copy", "map"],
      text: copy.map,
      x: 270,
      width: 650,
      y: 92,
      bottom: 100,
    },
  ];
}

/** The words around the map: its subject, and who decides what about it. */
export function ObservationHeader({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const labels = _getLabels(input).map((label) => {
    return { ...label, maxLines: MAX_LINES };
  });
  const type = useRoomyType({ step: "xs", rooms: labels });
  const { actorLabel, actionLabel } = input.decision;
  const { x, ...place } = TEAM;
  const [rooms] = useLabelStacks([
    { ...place, rows: [[actorLabel], [actionLabel]] },
  ]);
  return (
    <>
      {labels.map(({ path, ...label }) => {
        const fit = { slotId: path.join("."), fieldPath: path };
        return <RoomyLabel key={fit.slotId} {...{ ...label, type, fit }} />;
      })}
      {(["actorLabel", "actionLabel"] as const).map((field, row) => {
        const fieldPath = ["decision", field];
        const fit = { slotId: fieldPath.join("."), fieldPath };
        const text = input.decision[field];
        return <LabelInRoom key={field} {...{ ...rooms[row], text, x, fit }} />;
      })}
    </>
  );
}
