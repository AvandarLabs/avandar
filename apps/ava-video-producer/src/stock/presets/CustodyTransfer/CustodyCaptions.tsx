import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyCheckedLabel } from "./CustodyCheckedLabel";
import type { Input } from "./CustodyTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Supplied custody copy occupies fixed slots away from the supports. */
export function CustodyCaptions({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const statusSlotId =
    frame < 72
      ? "copy.offered"
      : input.outcome === "accepted"
        ? "copy.accepted"
        : "copy.waiting";
  return (
    <g opacity={motion.reveal(frame, 18)}>
      <CustodyCheckedLabel slotId="holders.sender" />
      <CustodyCheckedLabel slotId="holders.recipient" />
      <CustodyCheckedLabel slotId={statusSlotId} />
      <CustodyCheckedLabel slotId="copy.responsible" />
      <CustodyCheckedLabel
        slotId="copy.example"
        color={tokens.color.textMuted}
      />
    </g>
  );
}
