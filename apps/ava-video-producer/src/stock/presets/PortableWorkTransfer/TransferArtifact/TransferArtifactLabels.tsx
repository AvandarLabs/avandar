import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { getFirstFittingArrangement } from "../getFirstFittingArrangement";
import { TRANSFER_LAYOUT } from "../PortableWorkTransfer.constants";
import { useTransferLabelGeometry } from "../useTransferLabelGeometry";
import { makeTransferLabel, useTransferTextFit } from "../useTransferTextFit";
import type { TextArrangement } from "../getFirstFittingArrangement";
import type { useTransferArtifactPresentation } from "./useTransferArtifactPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useTransferArtifactPresentation>,
  "artifact" | "x" | "y" | "showIdentityTabs" | "isCopy"
> & { radius: number; index: number };

/** Beside the icon, as far as the open folio shows the card. */
const BESIDE_ICON = { x: 36, width: 124 };
/** Under the icon, from the card's own margin to the same right end. */
const UNDER_ICON = { x: 8, width: 152 };
/** Beside the icon, to the card's own right margin. */
const WHOLE_CARD = { x: 36, width: 196 };

/**
 * From the largest text to the most compact, with `y` from the card's top.
 * All but the last read whole through the open folio. The last is for type so
 * tall that a long name needs the whole card.
 */
const ARRANGEMENTS: readonly [TextArrangement, ...TextArrangement[]] = [
  {
    label: { ...BESIDE_ICON, y: 15, fontSize: 14, maxLines: 2 },
    id: { ...BESIDE_ICON, y: 62, fontSize: 12, maxLines: 1 },
  },
  {
    label: { ...BESIDE_ICON, y: 15, fontSize: 14, maxLines: 2 },
    id: { ...UNDER_ICON, y: 59.5, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...BESIDE_ICON, y: 12, fontSize: 12, maxLines: 3 },
    id: { ...BESIDE_ICON, y: 62, fontSize: 12, maxLines: 1 },
  },
  {
    label: { ...BESIDE_ICON, y: 12, fontSize: 12, maxLines: 3 },
    id: { ...UNDER_ICON, y: 59.5, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...WHOLE_CARD, y: 15, fontSize: 14, maxLines: 3 },
    id: { ...WHOLE_CARD, y: 62, fontSize: 12, maxLines: 2 },
  },
];

/** A card's name and ID, both readable inside the open folio. */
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
  const { role } = useTransferTextFit();
  const { showIdentityTabs } = props;
  const boxes = getFirstFittingArrangement({
    artifact,
    role,
    showIdentityTabs,
    arrangements: ARRANGEMENTS,
    x,
    y,
  });
  const fields = showIdentityTabs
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
        return makeTransferLabel({ text: artifact[field], box: boxes[field] });
      })}
    />
  );
}
