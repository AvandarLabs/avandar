import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { TRANSFER_LAYOUT } from "../PortableWorkTransfer.constants";
import { useTransferLabelGeometry } from "../useTransferLabelGeometry";
import { useTransferTextFit } from "../useTransferTextFit";
import type { TextBox } from "../getFirstFittingTextBox";
import type { useTransferArtifactPresentation } from "./useTransferArtifactPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useTransferArtifactPresentation>,
  "artifact" | "x" | "y" | "showIdentityTabs" | "isCopy"
> & { radius: number; index: number };

/** The part of a card's text column that shows through the open folio. */
const OPEN_WIDTH = 124;
const FULL_WIDTH = 196;

/** Baselines from the card's top, sizes and the lines each text should keep. */
const CARD_LINES = {
  label: { y: 15, fontSize: 14, maxLines: 2 },
  id: { y: 62, fontSize: 12, maxLines: 1 },
} as const;

/** Within the open folio, else on as few lines as the card allows. */
function _getColumns({
  field,
  x,
  y,
}: Readonly<{ field: keyof typeof CARD_LINES; x: number; y: number }>): [
  TextBox,
  TextBox,
  TextBox,
] {
  const { maxLines, fontSize, y: baseline } = CARD_LINES[field];
  const column = { x: x + 36, y: y + baseline, fontSize };
  return [
    { ...column, width: OPEN_WIDTH, maxLines },
    { ...column, width: FULL_WIDTH, maxLines },
    { ...column, width: FULL_WIDTH, maxLines: maxLines + 1 },
  ];
}

/** A card's name and ID, readable inside the open folio when they fit. */
export function TransferArtifactLabels(props: Readonly<Props>): ReactNode {
  const { index, isCopy, x, y, radius, artifact } = props;
  const variant = isCopy ? "copy" : "original";
  const geometry = {
    container: {
      left: x,
      top: y,
      ...TRANSFER_LAYOUT.card,
      radius,
      stroke: 0.5,
    },
    ...useTransferLabelGeometry(),
  };
  const { getLabel } = useTransferTextFit();
  const fields = props.showIdentityTabs
    ? (["label", "id"] as const)
    : (["label"] as const);
  return (
    <LabelSlots
      fits={fields.map((field) => {
        return {
          slotId: `artifacts.${index}.${variant}.${field}`,
          fieldPath: ["artifacts", index, field],
          ...geometry,
        };
      })}
      labels={fields.map((field) => {
        return getLabel({
          text: artifact[field],
          boxes: _getColumns({ field, x, y }),
        });
      })}
    />
  );
}
