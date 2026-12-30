import { VIDEO_FONT_REGISTRY } from "../../videoTheme/videoFontRegistry/VideoFonts";
import { getStrokeInsetFromPaint } from "../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { measureSlotForPaint } from "../textFit/measureSlotForPaint/measureSlotForPaint";
import { TextFitSlot } from "../textFit/TextFitSlot";
import { withEnclosingBounds } from "../textFit/textFitSlotHelpers";
import { usePaintMeasuredTextFit } from "../textFit/usePaintMeasuredTextFit";
import { useTextFitCollector } from "../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericText } from "./GenericText";
import { getPillTextSlot } from "./getSharedGraphicTextSlots";
import { PillShape } from "./PillShape";
import { Text } from "./Text";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  text: string;
  color: string;
  width: number;
  alignment?: "cap" | "ink";
  slotContext?: SingleLineTextSlot;
  /** Text-slot identity. The pill derives its own bounds. */
  fit?: Pick<TextFitHint, "slotId" | "fieldPath" | "classicValidation">;
};
type PillSlotOptions = Pick<
  Props,
  "x" | "y" | "text" | "color" | "width" | "alignment" | "fit"
> & {
  collector: ReturnType<typeof useTextFitCollector>;
  context: Props["slotContext"];
};

function _getCheckedSlot({
  slot,
  context,
}: Readonly<{
  slot: SingleLineTextSlot;
  context?: SingleLineTextSlot;
}>): SingleLineTextSlot | undefined {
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

function usePillSlot({
  x,
  y,
  text,
  color,
  width,
  alignment,
  fit,
  collector,
  context,
}: Readonly<PillSlotOptions>): SingleLineTextSlot {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const isPaintMeasured = usePaintMeasuredTextFit();
  const slot = getPillTextSlot({
    theme,
    x,
    y,
    text,
    color,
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
  if (
    !isPaintMeasured ||
    context ||
    VIDEO_FONT_REGISTRY[slot.role.fontId].source !== "curated"
  ) {
    return slot;
  }
  return _withRoundedPillBounds({ slot, theme, x, y, width, color });
}

function _withRoundedPillBounds({
  slot,
  theme,
  x,
  y,
  width,
  color,
}: Readonly<
  Pick<PillSlotOptions, "x" | "y" | "width" | "color"> & {
    slot: SingleLineTextSlot;
    theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  }
>): SingleLineTextSlot {
  const pill = theme.components.Pill;
  return withEnclosingBounds({
    slot,
    container: {
      left: x,
      top: y,
      width,
      height: pill.height,
      radius:
        Math.min(pill.radius, pill.height / 2) * theme.semantic.corner.scale,
      stroke: getStrokeInsetFromPaint({
        inset: 0.5,
        opacity: pill.strokeAlpha,
        color,
      }),
    },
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

type PillFit = {
  paint?: Omit<ComponentProps<typeof GenericText>, "children" | "fill">;
};

function _measurePillFit({
  slot,
  fit,
  role,
  filter,
}: Readonly<{
  slot: SingleLineTextSlot;
  fit: Props["fit"];
  role: SingleLineTextSlot["role"];
  filter: string | undefined;
}>): PillFit {
  const measured = measureSlotForPaint({
    collector: undefined,
    slot: _getReportedSlot({
      slot: { ...slot, role },
      fit,
      text: slot.text,
      item: "stock-graphic",
    }),
  });
  if (measured?.profile !== "generic") {
    // Classic paints through Text after admission.
    return {};
  }
  return {
    paint: {
      x: slot.x,
      y: slot.y,
      anchor: "middle",
      role: measured.slot.role,
      style: measured.style,
      run: measured.layout.lines[0]?.run,
      filter,
      slotId: slot.slotId,
    },
  };
}

function usePillFit({
  slot,
  fit,
  context,
  collector,
}: Readonly<{
  slot: SingleLineTextSlot;
  fit: Props["fit"];
  context: Props["slotContext"];
  collector: PillSlotOptions["collector"];
}>): PillFit | undefined {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const filter = GraphicThemeHooks.useGraphicFilter("text.graphic.pill");
  const isPaintMeasured = usePaintMeasuredTextFit();
  if (
    collector ||
    context ||
    isPaintMeasured === false ||
    (!fit && !isPaintMeasured)
  ) {
    return undefined;
  }
  return _measurePillFit({
    slot,
    fit,
    role: tokens.text.graphic.pill,
    filter,
  });
}

/** A themed pill-shaped tag in the caller's colour and width. */
export function Pill({
  slotContext,
  ...slotProps
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { x, y, width, text, fit, color } = slotProps;
  const slot = usePillSlot({
    ...slotProps,
    collector,
    context: slotContext,
  });
  const isCollecting = collector !== undefined && slotContext === undefined;
  const measured = usePillFit({ slot, fit, context: slotContext, collector });
  const checkedSlot = isCollecting
    ? undefined
    : _getCheckedSlot({ slot, context: slotContext });
  return (
    <g>
      <PillShape x={x} y={y} width={width} color={color} />
      {isCollecting ? (
        <TextFitSlot
          slot={_getReportedSlot({ slot, fit, text, item: collector.item })}
        />
      ) : null}
      {measured?.paint ? (
        <GenericText {...measured.paint} fill={color}>
          {text}
        </GenericText>
      ) : (
        <Text
          role="pill"
          x={slot.x}
          y={slot.y}
          fill={color}
          anchor="middle"
          slotContext={checkedSlot}
          fit={isCollecting || measured ? { skip: true } : undefined}
        >
          {text}
        </Text>
      )}
    </g>
  );
}
