import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { isTextInsideBox } from "./getFirstFittingTextBox";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { useTransferLabelGeometry } from "./useTransferLabelGeometry";
import { makeTransferLabel, useTransferTextFit } from "./useTransferTextFit";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { TextBox } from "./getFirstFittingTextBox";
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

/** One way to share an entry's height between a name and its ID. */
type EntryArrangement = {
  label: Pick<TextBox, "y" | "fontSize" | "maxLines">;
  id: Pick<TextBox, "y" | "fontSize" | "maxLines">;
};

/**
 * From the most like the card inside to the most compact, with `y` from the
 * row's top. Each keeps the name and the ID apart at their full line counts,
 * except the last, which only the longest names with the longest IDs need.
 */
const ARRANGEMENTS: readonly [EntryArrangement, ...EntryArrangement[]] = [
  {
    label: { y: 15, fontSize: 14, maxLines: 2 },
    id: { y: 62, fontSize: 12, maxLines: 2 },
  },
  {
    label: { y: 11, fontSize: 14, maxLines: 3 },
    id: { y: 63.7, fontSize: 12, maxLines: 2 },
  },
  {
    label: { y: 13, fontSize: 12, maxLines: 3 },
    id: { y: 62, fontSize: 12, maxLines: 2 },
  },
  {
    label: { y: 12, fontSize: 14, maxLines: 2 },
    id: { y: 47, fontSize: 12, maxLines: 3 },
  },
  {
    label: { y: 13, fontSize: 12, maxLines: 2 },
    id: { y: 46, fontSize: 12, maxLines: 3 },
  },
  {
    label: { y: 9, fontSize: 12, maxLines: 3 },
    id: { y: 54, fontSize: 12, maxLines: 3 },
  },
];

type EntryOptions = Readonly<
  Pick<Props, "artifact" | "showIdentityTabs" | "x" | "rowY"> & {
    role: ResolvedTypeStyle;
  }
>;

/** The columns of one entry in the first arrangement that holds its texts. */
function _getEntryBoxes({
  artifact,
  role,
  showIdentityTabs,
  x,
  rowY,
}: EntryOptions): { label: TextBox; id: TextBox } {
  const placed = ARRANGEMENTS.map(({ label, id }) => {
    return {
      label: { ...label, x, y: rowY + label.y, width: ENTRY_WIDTH },
      id: { ...id, x, y: rowY + id.y, width: ENTRY_WIDTH },
    };
  });
  return (
    placed.find(({ label, id }) => {
      return (
        isTextInsideBox({ text: artifact.label, role, box: label }) &&
        (!showIdentityTabs ||
          isTextInsideBox({ text: artifact.id, role, box: id }))
      );
    }) ?? placed[0]
  );
}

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
  const boxes = _getEntryBoxes({ artifact, role, showIdentityTabs, x, rowY });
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
