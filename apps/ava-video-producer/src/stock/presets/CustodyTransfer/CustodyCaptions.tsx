import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./CustodyTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
const CAPTION_TEXT = {
  x: 480,
  width: 800,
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
const HOLDER_TEXT = {
  y: 165,
  width: 300,
  fontSize: 18 as const,
  maxLines: 3,
  anchor: "middle" as const,
  breakLongWords: true,
  normalizeWhitespace: true,
} satisfies Pick<
  Parameters<typeof FitText>[0],
  | "y"
  | "width"
  | "fontSize"
  | "maxLines"
  | "anchor"
  | "breakLongWords"
  | "normalizeWhitespace"
>;

function _getCaptions({
  input,
  frame,
  textMuted,
}: Readonly<Props & { textMuted: string }>) {
  const status =
    frame < 72
      ? "offered"
      : input.outcome === "accepted"
        ? "accepted"
        : "waiting";
  return [
    { field: status, text: input.copy[status], y: 68, fontSize: 20 as const },
    {
      field: "responsible",
      text: input.copy.responsible,
      y: 468,
      fontSize: 16 as const,
    },
    {
      field: "example",
      text: input.copy.example,
      y: 550,
      fontSize: 14 as const,
      color: textMuted,
    },
  ];
}

/** Supplied custody copy occupies fixed slots away from the supports. */
export function CustodyCaptions({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const holders = [
    { role: "sender", text: input.holders.sender, x: 240 },
    { role: "recipient", text: input.holders.recipient, x: 720 },
  ];
  const captions = _getCaptions({
    input,
    frame,
    textMuted: tokens.color.textMuted,
  });
  return (
    <g opacity={motion.reveal(frame, 18)}>
      {holders.map(({ role, text, x }) => {
        return (
          <FitText
            key={role}
            {...HOLDER_TEXT}
            text={text}
            x={x}
            fit={{ slotId: `holders.${role}`, fieldPath: ["holders", role] }}
          />
        );
      })}
      {captions.map(({ field, ...caption }) => {
        return (
          <FitText
            key={caption.y}
            {...CAPTION_TEXT}
            {...caption}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          />
        );
      })}
    </g>
  );
}
