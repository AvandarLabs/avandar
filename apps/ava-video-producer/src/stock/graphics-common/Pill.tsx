import { VIDEO_FONT_REGISTRY } from "../../videoTheme/videoFontRegistry/VideoFonts";
import { StockRect } from "../primitives/StockRect";
import { useTextFitCollector } from "../textFit/TextFitCollectorContext";
import { TextFitSlot } from "../textFit/TextFitSlot";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPillTextSlot } from "./getSharedGraphicTextSlots";
import { Text } from "./Text";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  text: string;
  color: string;
  width: number;
  alignment?: "cap" | "ink";
  slotContext?: SingleLineTextSlot;
  /** Identity for the collector. The pill derives its own bounds. */
  fit?: Pick<TextFitHint, "slotId" | "fieldPath" | "classicValidation">;
};
function _getCheckedPillSlot(
  slot: SingleLineTextSlot,
  context?: SingleLineTextSlot,
): SingleLineTextSlot | undefined {
  if (context) {
    return {
      ...context,
      width: slot.width,
      height: slot.height,
      availableBounds: slot.availableBounds,
      unsupportedGeometry: slot.unsupportedGeometry,
    };
  }
  return VIDEO_FONT_REGISTRY[slot.role.fontId].source === "curated"
    ? slot
    : undefined;
}

/** A themed pill-shaped tag in the caller's colour and width. */
export function Pill({
  x,
  y,
  text,
  color,
  width,
  alignment,
  slotContext,
  fit,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getPillTextSlot({
    theme,
    x,
    y,
    text,
    width,
    alignment,
    identity: fit?.slotId
      ? {
          item: collector?.item ?? "graphic",
          slotId: fit.slotId,
          fieldPath: fit.fieldPath ?? [],
          tokenPath: "text.graphic.pill",
        }
      : undefined,
  });
  const isCollecting = collector !== undefined && slotContext === undefined;
  const checkedSlot = isCollecting
    ? undefined
    : _getCheckedPillSlot(slot, slotContext);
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
      {isCollecting ? (
        <TextFitSlot
          slot={{
            ...slot,
            item: collector.item,
            slotId: fit?.slotId ?? `text.graphic.pill:${text}`,
            fieldPath: fit?.fieldPath ?? [],
          }}
        />
      ) : null}
      <Text
        role="pill"
        x={slot.x}
        y={slot.y}
        fill={color}
        anchor="middle"
        slotContext={checkedSlot}
        fit={isCollecting ? { skip: true } : undefined}
      >
        {text}
      </Text>
    </g>
  );
}
