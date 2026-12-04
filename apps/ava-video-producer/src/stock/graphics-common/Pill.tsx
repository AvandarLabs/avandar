import { VIDEO_FONT_REGISTRY } from "../../videoTheme/videoFontRegistry/VideoFonts";
import { TextFitSlot } from "../textFit/TextFitSlot";
import { useTextFitCollector } from "../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPillTextSlot } from "./getSharedGraphicTextSlots";
import { PillShape } from "./PillShape";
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
type CheckedSlotOptions = {
  slot: SingleLineTextSlot;
  context?: SingleLineTextSlot;
};

type PillSlotOptions = Pick<
  Props,
  "x" | "y" | "text" | "width" | "alignment" | "fit"
> & {
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  collector: ReturnType<typeof useTextFitCollector>;
};

type ReportedSlotOptions = {
  slot: SingleLineTextSlot;
  fit: Props["fit"];
  text: string;
  item: string;
};

function _getCheckedSlot({
  slot,
  context,
}: Readonly<CheckedSlotOptions>): SingleLineTextSlot | undefined {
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

function _getPillSlot({
  x,
  y,
  text,
  width,
  alignment,
  fit,
  theme,
  collector,
}: Readonly<PillSlotOptions>): SingleLineTextSlot {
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
}: Readonly<ReportedSlotOptions>): SingleLineTextSlot {
  return {
    ...slot,
    item,
    slotId: fit?.slotId ?? `text.graphic.pill:${text}`,
    fieldPath: fit?.fieldPath ?? [],
  };
}

/** A themed pill-shaped tag in the caller's colour and width. */
export function Pill({
  color,
  slotContext,
  ...slotProps
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getPillSlot({ ...slotProps, theme, collector });
  const isCollecting = collector !== undefined && slotContext === undefined;
  const checkedSlot = isCollecting
    ? undefined
    : _getCheckedSlot({ slot, context: slotContext });
  const { x, y, width, text, fit } = slotProps;
  return (
    <g>
      <PillShape x={x} y={y} width={width} color={color} />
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
