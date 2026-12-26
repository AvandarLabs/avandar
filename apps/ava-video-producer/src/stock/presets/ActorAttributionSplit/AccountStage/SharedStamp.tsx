import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AccountStamp } from "../AccountStamp";
import { ACCOUNT_CUES } from "../attributionCues.constants";
import { getStageStamp } from "./getStageStamp";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  type: RoomyType;
};

/** Frames the shared stamp takes to go, at normal tempo. */
const FADE_FRAMES = 14;
/** Room before both own stamps have to stand. */
const MARGIN = 5;

/** The stamp of both people, which goes where it stands. */
export function SharedStamp({
  frame,
  input,
  accent,
  type,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { separate, seated } = ACCOUNT_CUES;
  const gone = getSteadyProgress({
    frame,
    from: separate,
    to: Math.min(separate + motion.scale(FADE_FRAMES), seated - MARGIN),
    easing: motion.travel.easing,
  });
  const { sharedAccountId: accountId } = input;
  return (
    <g data-shared-stamp="true" opacity={1 - gone}>
      <AccountStamp
        {...getStageStamp({ input, accountId, owner: "shared" })}
        slotId="accounts.shared.label"
        card="surface"
        color={quiet}
        type={type}
      />
    </g>
  );
}
