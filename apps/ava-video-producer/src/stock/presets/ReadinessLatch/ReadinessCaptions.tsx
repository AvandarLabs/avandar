import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ReadinessLatch.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; allReady: boolean };
const CAPTION_TEXT_PROPS = {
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
/** Paints the current latch state and example caption for `ReadinessLatch`. */
export function ReadinessCaptions({
  input,
  frame,
  allReady,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const stateField = allReady && frame >= 122 ? "released" : "held";
  const captions = [
    {
      field: stateField,
      text: input.copy[stateField],
      y: 572,
      fontSize: 16 as const,
    },
    {
      field: "example",
      text: input.copy.example,
      y: 596,
      fontSize: 12 as const,
      color: tokens.color.textMuted,
    },
  ];
  return (
    <g>
      {captions.map(({ field, ...caption }) => {
        return (
          <FitText
            key={caption.y}
            {...CAPTION_TEXT_PROPS}
            {...caption}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          />
        );
      })}
    </g>
  );
}
