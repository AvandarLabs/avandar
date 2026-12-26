import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BASELINES, PATH_ROOMS } from "../drillPlan/drillPlaces.constants";
import { GroupName } from "../GroupName/GroupName";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { LevelPlace } from "./usePathPlaces";
import type { ReactNode } from "react";

type Props = {
  value: string;
  /** Its place in the path, from 0. */
  index: number;
  place: LevelPlace;
  types: DrillTypes;
};

/** Half the height of the arrow, and how far its tip reaches. */
const ARROW = 5;
/** From the baseline up to the middle of the letters. */
const MIDDLE = 4.5;

/** One level of the path with the arrow that leads to it. */
export function PathLevel({
  value,
  index,
  place: { arrowX, nameX },
  types: { groups, heads },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const y = BASELINES.path + heads.drop;
  const top = y - MIDDLE - ARROW;
  return (
    <g data-breadcrumb-level={index + 1}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${arrowX} ${top}l${ARROW} ${ARROW}-${ARROW} ${ARROW}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={color.inactive}
        strokeWidth={strokeWidth}
      />
      <GroupName
        text={value}
        {...{ x: nameX, y, width: PATH_ROOMS.level, type: groups }}
        slotId={`selectionPath.${index}`}
        fieldPath={["selectionPath", index]}
        box={STOCK_TEXT_CANVAS}
      />
    </g>
  );
}
