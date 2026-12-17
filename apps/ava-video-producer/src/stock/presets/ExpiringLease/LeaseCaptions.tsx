import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LeaseLifetime } from "./LeaseLifetime";
import { EXPIRY_CUE } from "./leaseShape";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
const TEXT = {
  x: 480,
  width: 850,
  maxLines: 2,
  anchor: "middle" as const,
  breakLongWords: true,
  normalizeWhitespace: true,
} satisfies Pick<
  Parameters<typeof FitText>[0],
  | "x"
  | "width"
  | "maxLines"
  | "anchor"
  | "breakLongWords"
  | "normalizeWhitespace"
>;
type Caption = Pick<
  Parameters<typeof FitText>[0],
  "text" | "y" | "fontSize" | "color"
> & {
  fieldPath: readonly string[];
};

function _getCaptions({
  input,
  hasExpired,
  mutedColor,
}: Readonly<{
  input: Input;
  hasExpired: boolean;
  mutedColor: string;
}>): Caption[] {
  const custodyState = hasExpired ? "expired" : "held";
  return [
    {
      text: input.permissionLabel,
      fieldPath: ["permissionLabel"],
      y: 52,
      fontSize: 18,
    },
    {
      text: input.copy.dock,
      fieldPath: ["copy", "dock"],
      y: 486,
      fontSize: 16,
    },
    {
      text: input.copy[custodyState],
      fieldPath: ["copy", custodyState],
      y: 550,
      fontSize: 16,
    },
    {
      text: input.copy.example,
      fieldPath: ["copy", "example"],
      y: 585,
      fontSize: 12,
      color: mutedColor,
    },
  ];
}

/**
 * Possession and neutral-dock copy reflect authored expiry, never a successor.
 */
export function LeaseCaptions({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const hasExpired = frame >= EXPIRY_CUE;
  const captions = _getCaptions({
    input,
    hasExpired,
    mutedColor: tokens.color.textMuted,
  });
  return (
    <g>
      {captions.map(({ fieldPath, ...caption }) => {
        const slotId = fieldPath.join(".");
        return (
          <FitText
            key={slotId}
            {...TEXT}
            {...caption}
            fit={{ slotId, fieldPath }}
          />
        );
      })}
      {hasExpired ? (
        <FitText
          {...TEXT}
          text={input.copy.unassigned}
          y={518}
          fontSize={14}
          fit={{ slotId: "copy.unassigned", fieldPath: ["copy", "unassigned"] }}
        />
      ) : undefined}
      {input.showLifetime ? (
        <LeaseLifetime lifetime={input.lifetime} />
      ) : undefined}
    </g>
  );
}
