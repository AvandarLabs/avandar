import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  /** The outline of the line of the approach. */
  path: string;
  /** Where the learners are, in the order of the roster. */
  places: readonly Point[];
  /** How much of the line is shown, from 0 to 1. */
  progress: number;
};

/** Luminance values of the mask. Neither one is ever painted. */
const MASK_SHOWN = "white";
const MASK_HIDDEN = "black";
/** The stage, which the line never leaves. */
const STAGE = { x: 0, y: 0, width: 960, height: 600 };
/** Wide enough to uncover the heaviest line at every corner. */
const COVER = 20;
/** The room around the number of a learner, from their shoulder. */
const NUMBER_ROOM = { x: 8, y: -25, width: 18, height: 21 };

/**
 * Uncovers the line of the approach from its start, and leaves out the numbers
 * of the learners who pass it.
 */
export function ApproachMask({
  id,
  path,
  places,
  progress,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { width, height } = NUMBER_ROOM;
  const rooms = places.map(({ x, y }, index) => {
    return { number: index + 1, x: x + NUMBER_ROOM.x, y: y + NUMBER_ROOM.y };
  });
  return (
    <mask id={id} maskUnits="userSpaceOnUse" {...STAGE}>
      <SketchedShape
        shape={{ kind: "path", d: path }}
        // The cover stays smooth, however rough the line under it is.
        profile={{ ...sketch.shape, roughness: 0 }}
        fill="none"
        stroke={MASK_SHOWN}
        strokeWidth={COVER}
        pathLength={1}
        strokeDasharray={`${progress} 1`}
      />
      {rooms.map(({ number, x, y }) => {
        return (
          <StockRect
            key={number}
            data-number-room={number}
            {...{ x, y, width, height }}
            fill={MASK_HIDDEN}
          />
        );
      })}
    </mask>
  );
}
