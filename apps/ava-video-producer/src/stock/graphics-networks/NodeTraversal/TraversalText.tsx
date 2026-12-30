import { Motion } from "../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { Text } from "../../graphics-common/Text";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAVERSAL_ARRIVAL_CUE } from "./NodeTraversal.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof Text>,
  "children" | "fit" | "slotContext"
> & {
  children: string;
  fit: TextFitHint;
  frame: number;
  index: number;
};
type Arrival = Pick<Props, "frame" | "index">;

function useEntranceOffset({ frame, index }: Readonly<Arrival>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (motion.entranceStyle !== "rise") {
    return 0;
  }
  const cue = TRAVERSAL_ARRIVAL_CUE;
  const progress = Motion.ramp({
    frame,
    at: cue + index * motion.stagger.list,
    dur: motion.entrance.duration,
    easing: motion.entrance.easing,
  });
  return progress > 0
    ? Motion.mix({ t: progress, from: motion.entrance.distance, to: 0 })
    : 0;
}

function checkClassicWidth({
  slot,
  collector,
}: Readonly<{
  slot: ReturnType<typeof getSingleLineSlotFromHint>;
  collector: ReturnType<typeof useTextFitCollector>;
}>): boolean {
  if (getStockTextLayoutFromSlot(slot).ok) {
    return true;
  }
  // Classic admitted these labels by their frozen width even off canvas.
  return (
    measureSlotForPaint({ collector, slot: { ...slot, x: 480, y: 300 } }) !==
    undefined
  );
}

function usePosedFit({
  frame,
  index,
  fit,
  children,
  ...paint
}: Readonly<Props>): TextFitHint | undefined {
  const offset = useEntranceOffset({ frame, index });
  const { text } = GraphicThemeHooks.useGraphicTokens();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { role = "body", x, y, anchor = "start", size, fittedSize } = paint;
  const roleStyle = text.graphic[role];
  const isCurated = VIDEO_FONT_REGISTRY[roleStyle.fontId].source === "curated";
  if (offset === 0 && isCurated) {
    return fit;
  }
  const slot = getSingleLineSlotFromHint({
    ...getEffectiveStockTextStyle({
      role: roleStyle,
      codeRole: text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
      size,
      fittedSize,
    }),
    item: "node-traversal",
    tokenPath: `text.graphic.${role}`,
    ...{ text: children, x, y, anchor, hint: fit },
  });
  if (!isCurated) {
    return checkClassicWidth({ slot, collector })
      ? { ...fit, classicValidation: { policy: "unbounded" } }
      : undefined;
  }
  const bounds = slot.availableBounds;
  const posed = {
    ...slot,
    y: y + offset,
    availableBounds: bounds && { ...bounds, y: bounds.y + offset },
  };
  return measureSlotForPaint({ collector, slot: posed })
    ? { ...fit, skip: true }
    : undefined;
}

/** Checks NodeTraversal text in the translated entrance pose. */
export function TraversalText({
  frame,
  index,
  fit,
  children,
  ...paint
}: Readonly<Props>): ReactNode {
  const checkedFit = usePosedFit({ ...paint, frame, index, fit, children });
  return checkedFit ? (
    <Text {...paint} fit={checkedFit}>
      {children}
    </Text>
  ) : null;
}
