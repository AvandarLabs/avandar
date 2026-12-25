import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, CARD_PADDING } from "../consentLayout.constants";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { Input } from "../ReferralConsentWithdrawal.schema";
import type { ContactPose, ContactStatus } from "../useConsentScene";

/**
 * Refuses a status that a theme with measured letters sets too tall for its
 * place on `ContactCard`, before its lines would be moved together. Preflight
 * hears about every status the contact will carry, whichever frame it draws.
 */
export function useStrictStatus({
  pose: { slip },
  input: { labels },
  status: { bottom, y, ...label },
}: Readonly<{
  pose: ContactPose;
  input: Input;
  /** The status as it is painted now. */
  status: LabelRoom;
}>): void {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const top = y - label.fontSize;
  const [current, ...slotPath] = (label.fit.slotId ?? "").split(".").reverse();
  const slotName = slotPath.reverse().join(".");
  const getSlot = (name: string) => {
    return getRoomyLabelSlot({
      ...label,
      y,
      bottom,
      role,
      text: labels[name as ContactStatus],
      item: collector?.item ?? "stock-graphic",
      fit: {
        slotId: `${slotName}.${name}`,
        fieldPath: ["labels", name],
        container: {
          left: label.x - CARD_PADDING,
          top,
          width: CARD.width,
          height: bottom - top,
          radius: 0,
          stroke: 0,
        },
      },
    });
  };
  measureSlotForPaint({ collector, slot: getSlot(current) });
  if (collector && slip.permission.withdrawn) {
    ["withdrawn", "held"].forEach((name) => {
      collector.report(getSlot(name));
    });
  }
}
