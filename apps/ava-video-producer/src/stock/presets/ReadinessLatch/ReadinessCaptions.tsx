import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReadinessCaptionLine } from "./ReadinessCaptionLine";
import type { Input } from "./ReadinessLatch.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; allReady: boolean };

/** Shared action and state captions remain clear of the last dense ribbon. */
export function ReadinessCaptions({
  input,
  frame,
  allReady,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const isReleased = allReady && frame >= 122;
  const captions = [
    {
      slotId: isReleased ? "copy.released" : "copy.held",
      text: isReleased ? input.copy.released : input.copy.held,
      y: 572,
      fontSize: 16 as const,
    },
    {
      slotId: "copy.example",
      text: input.copy.example,
      y: 596,
      fontSize: 12 as const,
      color: tokens.color.textMuted,
    },
  ];
  return (
    <g>
      {captions.map((caption) => {
        return <ReadinessCaptionLine key={caption.y} {...caption} />;
      })}
    </g>
  );
}
