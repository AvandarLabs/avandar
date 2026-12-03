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
const PILL_PROPS = { name: "Pill", props: {} } as const;

function _getCheckedSlot(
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

function _getPillSlot(
  props: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
  collector: ReturnType<typeof useTextFitCollector>,
) {
  const { x, y, text, width, alignment, fit } = props;
  return getPillTextSlot({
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
}

function _getReportedSlot({
  slot,
  fit,
  text,
  item,
}: Readonly<{
  slot: SingleLineTextSlot;
  fit: Props["fit"];
  text: string;
  item: string;
}>): SingleLineTextSlot {
  return {
    ...slot,
    item,
    slotId: fit?.slotId ?? `text.graphic.pill:${text}`,
    fieldPath: fit?.fieldPath ?? [],
  };
}

/** A themed pill-shaped tag in the caller's colour and width. */
export function Pill(props: Readonly<Props>): ReactNode {
  const { x, y, text, color, width, slotContext, fit } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getPillSlot(props, theme, collector);
  const isCollecting = collector !== undefined && slotContext === undefined;
  const checkedSlot = isCollecting
    ? undefined
    : _getCheckedSlot(slot, slotContext);
  const pill = GraphicThemeHooks.useGraphicProps(PILL_PROPS);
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
          slot={_getReportedSlot({ slot, fit, text, item: collector.item })}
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
