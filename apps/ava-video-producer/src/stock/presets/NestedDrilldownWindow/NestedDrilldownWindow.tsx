import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DrillCard } from "./DrillCard/DrillCard";
import { DrillGroups } from "./DrillGroups/DrillGroups";
import { getDrillMoment } from "./drillMoment/getDrillMoment";
import { useDrillPaints } from "./drillPaints/useDrillPaints";
import { DrillPath } from "./DrillPath/DrillPath";
import {
  BASELINES,
  STAGE_X,
  WORD_BOTTOMS,
} from "./drillPlan/drillPlaces.constants";
import { getDrillPlan } from "./drillPlan/getDrillPlan";
import { useDrillTypes } from "./drillPlan/useDrillTypes";
import { DrillSubgroups } from "./DrillSubgroups/DrillSubgroups";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};

/**
 * Records in groups, narrowed down to one group and then to one of its
 * subgroups. A window opens around each choice, and the cards inside it are
 * the same ones from the first frame to the last.
 */
export function NestedDrilldownWindow({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { labels, selectionPath, selectionStyle } = input;
  const plan = getDrillPlan(input);
  const parts = {
    plan,
    moment: getDrillMoment({ frame, motion, numLevels: selectionPath.length }),
    paints: useDrillPaints({ accent, selectionStyle }),
    types: useDrillTypes({ input, plan }),
  };
  return (
    <g opacity={parts.moment.overview}>
      <LabelInRoom
        fit={{ slotId: "labels.title", fieldPath: ["labels", "title"] }}
        text={labels.title}
        x={STAGE_X.left}
        y={BASELINES.title}
        width={STAGE_X.right - STAGE_X.left}
        fontSize={parts.types.title}
        maxLines={2}
        bottom={WORD_BOTTOMS.title}
      />
      <DrillPath {...parts} input={input} />
      <DrillGroups {...parts} {...{ frame, input }} />
      {plan.subgroups.length > 0 ? (
        <DrillSubgroups {...parts} {...{ frame, input }} />
      ) : null}
      {plan.cards.map((card) => {
        return <DrillCard key={card.record.id} {...parts} card={card} />;
      })}
    </g>
  );
}
