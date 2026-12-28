import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useSetAsideInk } from "../../../primitives/RoomyLabel/useSetAsideInk";
import { SUBSCRIPTION_PANEL } from "../subscriptionLayoutHelpers";
import { SubscriptionLiteral } from "../SubscriptionLiteral";
import { ExcludedMark } from "./ExcludedMark";
import { SubscriptionRowLabel } from "./SubscriptionRowLabel";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { SubscriptionRowType } from "./useSubscriptionRowType";
import type { ReactNode } from "react";

type Props = {
  record: Input["records"][number];
  rowIndex: number;
  viewIndex: number;
  isExcluded: boolean;
  /** The baseline of its category, for the usual type size. */
  y: number;
  rowType: SubscriptionRowType;
  panel: TextFitContainer;
};

const { inset, words, mark } = SUBSCRIPTION_PANEL;
/** Half the height of a digit, as a share of the type size. */
const HALF_DIGIT = 0.36;

/** Which field each part of a row shows, and the card that bounds it. */
function _getRowFits({
  rowIndex,
  viewIndex,
  panel: container,
}: Readonly<Pick<Props, "rowIndex" | "viewIndex" | "panel">>) {
  const slotId = `views.${viewIndex}.records.${rowIndex}`;
  const path = ["records", rowIndex];
  const getFit = (field: string) => {
    const fieldPath = [...path, field];
    return { slotId: `${slotId}.${field}`, fieldPath, container };
  };
  return {
    number: { slotId: `${slotId}.index`, fieldPath: path, container },
    category: getFit("category"),
    value: getFit("value"),
  };
}

/** One record in one view: number, category and value, or marked as out. */
export function SubscriptionRow({
  record,
  rowIndex,
  viewIndex,
  isExcluded,
  y,
  rowType: { type, number, category, value },
  panel,
}: Readonly<Props>): ReactNode {
  const usual = useCardInk("surface");
  const excluded = useSetAsideInk();
  const color = isExcluded ? excluded : usual;
  const { fontSize, drop } = type;
  const fits = _getRowFits({ rowIndex, viewIndex, panel });
  const x = panel.left + words;
  const label = { type, color, rowY: y };
  return (
    <g
      data-source-record={record.id}
      data-excluded-row={isExcluded ? record.id : undefined}
    >
      <SubscriptionRowLabel
        {...{ ...label, value: rowIndex + 1, part: number, fit: fits.number }}
        x={panel.left + inset}
      />
      <SubscriptionLiteral
        {...{ ...fits.category, x, fontSize, color, y: y + drop }}
        value={record.category}
        width={category.width}
      />
      <SubscriptionRowLabel
        {...{ ...label, x, value: record.value, part: value, fit: fits.value }}
      />
      {isExcluded ? (
        <ExcludedMark
          recordId={record.id}
          x={panel.left + panel.width - inset - mark.size / 2}
          y={y + drop + value.y - HALF_DIGIT * fontSize}
          color={excluded}
        />
      ) : undefined}
    </g>
  );
}
