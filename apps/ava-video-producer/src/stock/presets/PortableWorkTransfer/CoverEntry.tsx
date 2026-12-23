import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { getFirstFittingArrangement } from "./getFirstFittingArrangement";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { useTransferLabelGeometry } from "./useTransferLabelGeometry";
import { makeTransferLabel, useTransferTextFit } from "./useTransferTextFit";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { TextArrangement } from "./getFirstFittingArrangement";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = {
  artifact: Input["artifacts"][number];
  index: number;
  showIdentityTabs: boolean;
  x: number;
  /** Top of the entry's row, shared with the card it names. */
  rowY: number;
  /** The whole cover, which the entry must stay inside. */
  container: TextFitContainer;
};

const ENTRY_WIDTH =
  TRANSFER_LAYOUT.folio.width - 2 * TRANSFER_LAYOUT.folio.padding;

/** The entry's one column, which both of its texts use. */
const COLUMN = { x: 0, width: ENTRY_WIDTH };

/**
 * From the most like the card inside to the most compact, with `y` from the
 * row's top. Each keeps the name and the ID apart at their full line counts,
 * except the last, which only the longest names with the longest IDs need.
 */
const ARRANGEMENTS: readonly [TextArrangement, ...TextArrangement[]] = [
  {
    label: { ...COLUMN, y: 15, fontSize: 14, maxLines: 2 },
    id: { ...COLUMN, y: 62, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...COLUMN, y: 11, fontSize: 14, maxLines: 3 },
    id: { ...COLUMN, y: 63.7, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...COLUMN, y: 13, fontSize: 12, maxLines: 3 },
    id: { ...COLUMN, y: 62, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...COLUMN, y: 12, fontSize: 14, maxLines: 2 },
    id: { ...COLUMN, y: 47, fontSize: 12, maxLines: 3 },
  },
  {
    label: { ...COLUMN, y: 13, fontSize: 12, maxLines: 2 },
    id: { ...COLUMN, y: 46, fontSize: 12, maxLines: 3 },
  },
  {
    label: { ...COLUMN, y: 9, fontSize: 12, maxLines: 3 },
    id: { ...COLUMN, y: 54, fontSize: 12, maxLines: 3 },
  },
];

/** One line of the cover's inventory: a name, and its ID if IDs are shown. */
export function CoverEntry({
  artifact,
  index,
  showIdentityTabs,
  x,
  rowY,
  container,
}: Readonly<Props>): ReactNode {
  const { role } = useTransferTextFit();
  const geometry = useTransferLabelGeometry();
  const boxes = getFirstFittingArrangement({
    artifact,
    role,
    showIdentityTabs,
    arrangements: ARRANGEMENTS,
    x,
    y: rowY,
  });
  const fields = showIdentityTabs
    ? (["label", "id"] as const)
    : (["label"] as const);
  return (
    <LabelSlots
      fits={fields.map((field) => {
        return {
          ...geometry,
          container,
          slotId: `artifacts.${index}.cover.${field}`,
          fieldPath: ["artifacts", index, field],
        };
      })}
      labels={fields.map((field) => {
        return makeTransferLabel({ text: artifact[field], box: boxes[field] });
      })}
    />
  );
}
