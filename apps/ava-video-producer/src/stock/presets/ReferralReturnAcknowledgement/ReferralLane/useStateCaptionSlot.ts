import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
  const bottom = y + room.bottom;
  return (state) => {
    const slot = getSlotWithRoomForSpacing({
      bottom,
      slot: getWrappedSlotFromHint({
        text: copy[state],
        hint: {
          slotId: `referrals.${index}.stateCaption.${state}`,
          fieldPath: ["copy", state],
        },
        x: 118,
        y: y + drop,
        width: room.width,
        fontSize,
        maxLines: room.maxLines,
        breakLongWords: true,
        normalizeWhitespace: true,
        item: collector?.item ?? "stock-graphic",
        tokenPath: "text.graphic.data",
        role,
      }),
    });
    return { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) };
  };
}
