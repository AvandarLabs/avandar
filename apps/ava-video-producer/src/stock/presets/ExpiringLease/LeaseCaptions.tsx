import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LeaseCenteredCaption } from "./LeaseCenteredCaption";
import { LeaseLifetimeCaption } from "./LeaseLifetimeCaption";
import { EXPIRY_CUE } from "./leaseShape";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
type CaptionItem = {
  slotId: string;
  text: string;
  y: number;
  fontSize: FitTextSize;
  color?: string;
};

function _buildCaptionItems(
  input: Readonly<Input>,
  frame: number,
  mutedColor: string,
): CaptionItem[] {
  const isHeld = frame < EXPIRY_CUE;
  return [
    {
      slotId: "permissionLabel",
      text: input.permissionLabel,
      y: 52,
      fontSize: 18,
    },
    { slotId: "copy.dock", text: input.copy.dock, y: 486, fontSize: 16 },
    {
      slotId: isHeld ? "copy.held" : "copy.expired",
      text: isHeld ? input.copy.held : input.copy.expired,
      y: 550,
      fontSize: 16,
    },
    {
      slotId: "copy.example",
      text: input.copy.example,
      y: 585,
      fontSize: 12,
      color: mutedColor,
    },
    ...(isHeld
      ? []
      : [
          {
            slotId: "copy.unassigned",
            text: input.copy.unassigned,
            y: 518,
            fontSize: 14 as const,
          },
        ]),
  ];
}

/**
 * Possession and neutral-dock copy reflect authored expiry, never a successor.
 */
export function LeaseCaptions({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const items = _buildCaptionItems(input, frame, tokens.color.textMuted);
  return (
    <g>
      {items.map((item) => {
        return <LeaseCenteredCaption key={item.y} {...item} />;
      })}
      {input.showLifetime ? (
        <LeaseLifetimeCaption lifetime={input.lifetime} />
      ) : undefined}
    </g>
  );
}
