import { VIDEO_FONT_REGISTRY } from "../../videoTheme/videoFontRegistry/VideoFonts";
import { measureSlotForPaint } from "../textFit/measureSlotForPaint";
import { TextFitSlot } from "../textFit/TextFitSlot";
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

type PillFitOptions = {
  slot: SingleLineTextSlot;
  fit: Props["fit"];
  context: Props["slotContext"];
  collector: PillSlotOptions["collector"];
};

type PillFit = {
  paint?: Omit<ComponentProps<typeof GenericText>, "children" | "fill">;
};

function usePillFit({
  slot,
  fit,
  context,
  collector,
}: Readonly<PillFitOptions>): PillFit | undefined {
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
  const measured = measureSlotForPaint({
    collector: undefined,
    slot: _getReportedSlot({
      slot: { ...slot, role: tokens.text.graphic.pill },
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

/** A themed pill-shaped tag in the caller's colour and width. */
export function Pill({
  color,
  slotContext,
  ...slotProps
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { x, y, width, text, fit } = slotProps;
  const slot = _getPillSlot({ ...slotProps, theme, collector });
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
