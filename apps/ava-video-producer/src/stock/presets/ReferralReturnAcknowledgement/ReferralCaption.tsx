import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { REFERRAL_ROOMS } from "./referralRooms.constants";
import { useThemedType } from "./useThemedType";
import type { ReactNode } from "react";

type Props = { text: string };

/** The line over both services that says what the graphic shows. */
export function ReferralCaption({ text }: Readonly<Props>): ReactNode {
  const { caption } = REFERRAL_ROOMS;
  const { fontSize, drop } = useThemedType({
    step: "xs",
    rooms: [{ ...caption, text }],
  });
  return (
    <LabelInRoom
      {...{ ...caption, text, fontSize }}
      fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
      x={50}
      y={caption.y + drop}
    />
  );
}
