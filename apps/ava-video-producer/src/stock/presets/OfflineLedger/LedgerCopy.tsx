import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LedgerCheckedLabel } from "./LedgerCheckedLabel";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
/** Captions change with connectivity while the completed work remains. */
export function LedgerCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  const slots = [
    {
      slotId: frame < 36 ? "copy.connected" : "copy.offline",
      color: tokens.color.text,
    },
    { slotId: "surfaceLabel", color: tokens.color.text },
    ...(frame >= 44
      ? [{ slotId: "copy.storage", color: tokens.color.text }]
      : []),
    ...(frame >= 108
      ? [{ slotId: "copy.retained", color: tokens.color.text }]
      : []),
    { slotId: "copy.example", color: tokens.color.textMuted },
  ];
  return (
    <g>
      {slots.map(({ slotId, color }) => {
        return (
          <LedgerCheckedLabel key={slotId} slotId={slotId} color={color} />
        );
      })}
    </g>
  );
}
