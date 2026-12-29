import { DrillBox } from "../DrillBox";
import { CARD } from "../drillPlan/drillPlaces.constants";
import { getMovedBox } from "../drillPlan/getMovedBox";
import { GroupName } from "../GroupName/GroupName";
import { CardName } from "./CardName";
import type { DrillMoment } from "../drillMoment/getDrillMoment";
import type { DrillPaints } from "../drillPaints/useDrillPaints";
import type { DrillPlan, PlanCard } from "../drillPlan/drillPlan.types";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { ReactNode } from "react";

type Props = {
  card: PlanCard;
  plan: DrillPlan;
  moment: DrillMoment;
  paints: DrillPaints;
  types: DrillTypes;
};

/** How strong a card is, and how far it is marked as one of the last. */
function _getCardLook({
  card: { opened, chosen },
  plan,
  moment: { group, subgroup },
}: Readonly<Pick<Props, "card" | "plan" | "moment">>) {
  const isOneLevel = plan.subgroups.length === 0;
  const last = isOneLevel ? group : subgroup;
  const isLast = isOneLevel ? opened !== undefined : chosen !== undefined;
  return {
    opacity: opened ? (isLast ? 1 : 1 - subgroup.gone) : 1 - group.gone,
    marked: isLast ? last.marked : 0,
    isSettled: isLast && last.isCommitted,
  };
}

/**
 * One record from the first frame to the last. It leaves where it stands, or
 * moves on with the others that stay. In the second window it also tells the
 * value that all of its records have in common.
 */
export function DrillCard({
  card,
  plan,
  moment,
  paints,
  types,
}: Readonly<Props>): ReactNode {
  const { record, index, overview, opened, chosen } = card;
  const { opacity, marked, isSettled } = _getCardLook({ card, plan, moment });
  const box = getMovedBox({
    from: getMovedBox({ from: overview, to: opened, step: moment.group }),
    to: chosen,
    step: moment.subgroup,
  });
  return opacity > 0 ? (
    <g data-record-card={record.id} opacity={opacity}>
      <DrillBox
        data-record-id={record.id}
        data-detail-id={isSettled ? record.id : undefined}
        {...{ box, paints, marked }}
        on="surface"
        corner="card"
        fill={paints.card}
      />
      <CardName
        text={record.label}
        color={paints.cardInk}
        {...{ index, box, plan, types }}
      />
      {chosen && isSettled ? (
        <GroupName
          text={record.groups[1]}
          x={box.x + CARD.inset}
          y={box.y + plan.cardHeight + CARD.valueBaseline}
          width={box.width - 2 * CARD.inset}
          type={types.groups}
          slotId={`records.${index}.value`}
          fieldPath={["records", index, "groups", 1]}
          box={box}
          color={paints.cardInk}
        />
      ) : null}
    </g>
  ) : null;
}
