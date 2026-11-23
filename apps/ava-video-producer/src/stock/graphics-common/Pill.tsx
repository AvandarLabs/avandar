import { VIDEO_FONT_REGISTRY } from "../../videoTheme/videoFontRegistry/VideoFonts";
import { StockRect } from "../primitives/StockRect";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPillTextSlot } from "./getSharedGraphicTextSlots";
import { Text } from "./Text";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  text: string;
  color: string;
  width: number;
  alignment?: "cap" | "ink";
  slotContext?: SingleLineTextSlot;
};
/** A themed pill-shaped tag in the caller's colour and width. */
export function Pill({
  x,
  y,
  text,
  color,
  width,
  alignment,
  slotContext,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slot = getPillTextSlot({ theme, x, y, text, width, alignment });
  const pill = GraphicThemeHooks.useGraphicProps({
    name: "Pill",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <StockRect
        x={x}
        y={y}
        width={width}
        height={pill.height}
        rx={scales.corner(Math.min(pill.radius, pill.height / 2))}
        fill={color}
        fillOpacity={scales.wash(pill.fillAlpha)}
        stroke={color}
        strokeOpacity={pill.strokeAlpha}
      />
      <PillText {...{ text, color, slot, slotContext }} />
    </g>
  );
}

function PillText({
  text,
  color,
  slot,
  slotContext,
}: Readonly<{
  text: string;
  color: string;
  slot: SingleLineTextSlot;
  slotContext?: SingleLineTextSlot;
}>): ReactNode {
  const checkedSlot =
    slotContext ??
    (VIDEO_FONT_REGISTRY[slot.role.fontId].source === "curated"
      ? slot
      : undefined);
  return (
    <Text
      role="pill"
      x={slot.x}
      y={slot.y}
      fill={color}
      anchor="middle"
      slotContext={checkedSlot}
    >
      {text}
    </Text>
  );
}
