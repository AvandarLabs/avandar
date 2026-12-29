import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { FitText } from "../../primitives/FitText/FitText";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

/** The shared label and leaf transform at the current frame. */
export type TradeoffLeafPose = {
  angle: number;
  scaleX: number;
  container: TextFitContainer;
};

type Props = Omit<ComponentProps<typeof FitText>, "fit"> & {
  pose: TradeoffLeafPose;
  fieldPath: NonNullable<TextFitHint["fieldPath"]>;
};

type IsInsideCanvasOptions = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  pose: Readonly<TradeoffLeafPose>;
};

function _isInsideCanvas({
  left,
  top,
  right,
  bottom,
  pose,
}: Readonly<IsInsideCanvasOptions>): boolean {
  const { angle, scaleX } = pose;
  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [left, right].every((x) => {
    return [top, bottom].every((y) => {
      const relativeX = (x - 480) * scaleX;
      const relativeY = y - 170;
      const canvasX = 480 + cosine * relativeX - sine * relativeY;
      const canvasY = 170 + sine * relativeX + cosine * relativeY;
      return canvasX >= 0 && canvasX <= 960 && canvasY >= 0 && canvasY <= 600;
    });
  });
}

function _isPaintOutsideCanvas({
  slot,
  pose,
}: Readonly<{
  slot: ReturnType<typeof getWrappedSlotFromHint>;
  pose: Readonly<TradeoffLeafPose>;
}>): boolean {
  const { left, top, width, height } = pose.container;
  if (
    _isInsideCanvas({
      left,
      top,
      right: left + width,
      bottom: top + height,
      pose,
    })
  ) {
    return false;
  }
  const paint = getStockTextPaint(slot);
  return Boolean(
    paint &&
    !_isInsideCanvas({
      left: paint.xMin,
      top: paint.yMin,
      right: paint.xMax,
      bottom: paint.yMax,
      pose,
    }),
  );
}

function _getUnsafeTravelField({
  theme,
  slot,
  pose,
}: Readonly<{
  theme: ResolvedVideoTheme;
  slot: ReturnType<typeof getWrappedSlotFromHint>;
  pose: Readonly<TradeoffLeafPose>;
}>): string | undefined {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic never checked a label along its travel. */
  if (VIDEO_FONT_REGISTRY[slot.role.fontId].source !== "curated") {
    return undefined;
  }
  // Certify the whole interval, including frames between preflight samples.
  const { minimum, maximum } = getChartMotionProgressBounds(theme, "travel");
  if (minimum >= 0 && maximum <= 1 && !_isPaintOutsideCanvas({ slot, pose })) {
    return undefined;
  }
  const { easingProfile } = theme.semantic.motion;
  return easingProfile === "authored"
    ? "motion.travel.easing"
    : `motion.easingProfiles.${easingProfile}`;
}

function _reportUnsafeTravel({
  slot,
  field,
  collector,
}: Readonly<{
  slot: ReturnType<typeof getWrappedSlotFromHint>;
  field: string;
  collector: ReturnType<typeof useTextFitCollector>;
}>): null {
  if (!collector) {
    throw new Error(
      `${slot.item}/${slot.slotId}: unsupported-geometry (${field})`,
    );
  }
  collector.report({
    ...slot,
    tokenPath: field,
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField: field,
  });
  return null;
}

/** Checks the leaf box and certifies travel for curated paint. */
export function TradeoffLeafLabel({
  pose,
  fieldPath,
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const role = theme.semantic.text.graphic.data;
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    role,
    item: collector?.item ?? "stock-graphic",
    tokenPath: "text.graphic.data",
    anchor: label.anchor ?? "start",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath, container: pose.container },
  });
  const travelField = _getUnsafeTravelField({ theme, slot, pose });
  if (travelField) {
    return _reportUnsafeTravel({ slot, field: travelField, collector });
  }
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedFitText fitted={fitted} color={color} />;
}
