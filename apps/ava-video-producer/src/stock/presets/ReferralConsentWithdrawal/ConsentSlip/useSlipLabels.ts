import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD_PADDING, getRowTop, SLIP } from "../consentLayoutHelpers";
import { useStackedLabels } from "../useStackedLabels";
import { useSlipWitness } from "./useSlipWitness";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ReferralConsentWithdrawal.schema";
import type { SlipPose } from "../useConsentScene";

type SlipLine = {
  name: string;
  /** The wording that shows now, and then the others that take its place. */
  texts: string[];
  fieldPath: LabelRoom["fit"]["fieldPath"];
};

/** Whom a permission is for, what for if shown, and whether it still holds. */
function _getSlipLines({
  slip: { index, permission, isWithdrawn },
  input: { labels, showPurpose },
}: Readonly<{ slip: SlipPose; input: Input }>): SlipLine[] {
  const status = isWithdrawn ? "withdrawn" : "permitted";
  const fields = showPurpose
    ? (["recipient", "purpose"] as const)
    : (["recipient"] as const);
  return [
    ...fields.map((field) => {
      return {
        name: field,
        texts: [permission[field]],
        fieldPath: ["permissions", index, field],
      };
    }),
    {
      name: `status.${status}`,
      texts: [labels[status], labels.permitted, labels.withdrawn],
      fieldPath: ["labels", status],
    },
  ];
}

/** The words on one `ConsentSlip` while it lies flat, from the top down. */
export function useSlipLabels({
  slip,
  input,
}: Readonly<{ slip: SlipPose; input: Input }>): LabelRoom[] {
  const { index, permission, isWithdrawn } = slip;
  const top = getRowTop(index);
  const width = SLIP.width - 2 * CARD_PADDING;
  const container: TextFitContainer = {
    left: SLIP.x,
    top,
    width: SLIP.width,
    height: SLIP.height,
    radius: GraphicThemeHooks.useGraphicShapeScales().corner(5),
    stroke: 0.5,
  };
  const lines = _getSlipLines({ slip, input });
  const places = useStackedLabels({
    labels: lines.map(prop("texts")),
    width,
    top: top + CARD_PADDING,
    bottom: top + SLIP.height - CARD_PADDING,
  });
  const labels = lines.map(({ name, texts, fieldPath }, line) => {
    return {
      text: texts[0],
      x: SLIP.x + CARD_PADDING,
      width,
      maxLines: 3,
      ...places[line],
      fit: { slotId: `permissions.${index}.${name}`, fieldPath, container },
    };
  });
  useSlipWitness({
    label: labels[labels.length - 1],
    text: input.labels.withdrawn,
    index,
    isNeeded: permission.withdrawn && !isWithdrawn,
  });
  return labels;
}
