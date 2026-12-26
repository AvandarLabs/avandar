import { useCardLineInk } from "../../../primitives/RoomyLabel/useCardLineInk";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getPagePoint,
  KEY_RADIUS,
  type Point,
  RING_RADIUS,
} from "../reviewLayout.constants";
import { KeyBadge } from "./KeyBadge";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** Rings nearer to each other than this are one ring. */
const ONE_PLACE = 1;

/** The names whose place is not already ringed for the one before. */
function _listRingedNames(labels: Input["labels"]): Input["labels"] {
  const [first, second] = labels.map(getPagePoint);
  return Math.hypot(second.x - first.x, second.y - first.y) < ONE_PLACE
    ? labels.slice(0, 1)
    : labels;
}

/** The line from a ring to its key, between their edges. */
function _getLeader({ from, to }: Readonly<{ from: Point; to: Point }>) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length];
  return {
    x1: from.x + dx * RING_RADIUS,
    y1: from.y + dy * RING_RADIUS,
    x2: to.x - dx * KEY_RADIUS,
    y2: to.y - dy * KEY_RADIUS,
  };
}

/** Where the two names stand on the page, with the keys of their cards. */
export function NamePlaces({
  labels,
  keys,
}: Readonly<{
  labels: Input["labels"];
  keys: readonly Point[];
}>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const line = {
    ...{ strokeWidth, profile: sketch.shape },
    stroke: useCardLineInk("surface"),
  };
  return (
    <>
      {_listRingedNames(labels).map((label) => {
        const { x, y } = getPagePoint(label);
        return (
          <g key={label.id} data-label-anchor={label.id}>
            <SteadyShape
              {...line}
              shape={{ kind: "circle", cx: x, cy: y, r: RING_RADIUS }}
            />
          </g>
        );
      })}
      {labels.map((label, index) => {
        const leader = _getLeader({
          from: getPagePoint(label),
          to: keys[index],
        });
        return (
          <g key={label.id}>
            <g data-label-leader={label.id}>
              <SteadyShape {...line} shape={{ kind: "line", ...leader }} />
            </g>
            <KeyBadge on="page" index={index} center={keys[index]} />
          </g>
        );
      })}
    </>
  );
}
