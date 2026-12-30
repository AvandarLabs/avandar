import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

const MAX_LINES = 3;

type Label = {
  path: string[];
  text: string;
  x: number;
  y: number;
  width: number;
  bottom: number;
};

/** Two columns over the graphic, and one line under it. */
function _getLabels({
  copy,
  decision,
  referenceCondition,
}: Readonly<Input>): Label[] {
  const first = { x: 45, width: 340 };
  const second = { x: 405, width: 520 };
  const top = { y: 26, bottom: 48 };
  const lower = { y: 61, bottom: 83 };
  const { actorLabel, actionLabel } = decision;
  return [
    { text: copy.map, path: ["copy", "map"], ...first, ...top },
    {
      text: referenceCondition,
      path: ["referenceCondition"],
      ...second,
      ...top,
    },
    { text: actorLabel, path: ["decision", "actorLabel"], ...first, ...lower },
    {
      text: actionLabel,
      path: ["decision", "actionLabel"],
      ...second,
      ...lower,
    },
    {
      text: copy.disclaimer,
      path: ["copy", "disclaimer"],
      x: 45,
      y: 581,
      width: 880,
      bottom: 600,
    },
  ];
}

/** The reference condition, who decides what, and what this does not show. */
export function ShadeHeader({ input }: Readonly<{ input: Input }>): ReactNode {
  const labels = _getLabels(input).map((label) => {
    return { ...label, maxLines: MAX_LINES };
  });
  const type = useRoomyType({ step: "xs", rooms: labels });
  return labels.map(({ path, ...label }) => {
    const fit = { slotId: path.join("."), fieldPath: path };
    return <RoomyLabel key={fit.slotId} {...label} type={type} fit={fit} />;
  });
}
