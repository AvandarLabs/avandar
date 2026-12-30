import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReferralLabelSlot } from "../getReferralLabelSlot";
import { REFERRAL_ROOMS } from "../referralRooms.constants";
import { useThemedType } from "../useThemedType";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReferralState } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

/**
 * Sets the words for any state in the caption line of one referral, all in
 * the same size of type. Read by `ReferralStateCaption`, which paints one of
 * them and measures the others.
 */
export function useStateCaptionSlot({
  copy,
  index,
  y,
}: Readonly<{
  copy: Input["copy"];
  /** The place of the referral in the list. */
  index: number;
  /** The caption line of its row. */
  y: number;
}>): (state: ReferralState) => WrappedTextSlot {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { state: room } = REFERRAL_ROOMS;
  const { fontSize, drop } = useThemedType({
    step: "3xs",
    rooms: [copy.waiting, copy.attendedOpen, copy.closed].map((text) => {
      return { ...room, text };
    }),
  });
  return (state) => {
    return getReferralLabelSlot({
      ...room,
      text: copy[state],
      fit: {
        slotId: `referrals.${index}.stateCaption.${state}`,
        fieldPath: ["copy", state],
      },
      x: 118,
      y: y + drop,
      bottom: y + room.bottom,
      fontSize,
      item: collector?.item ?? "stock-graphic",
      role,
    });
  };
}
