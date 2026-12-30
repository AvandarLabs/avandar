import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { STOCK_LOOP_FRAMES } from "../../../registry/legacyStockEntry";
import {
  getWrappedSlotFromHint,
  withContainer,
} from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CONTRAST_LABEL_TEXT,
  CONTRAST_VALUE_TEXT,
} from "../ContrastRowLayout/getContrastRowLayout/getContrastRowLayout";
import {
  getAlternativePanel,
  getAlternativePanelContainer,
} from "../getAlternativePanel";
import { getContrastAlternativePose } from "../getContrastAlternativePose";
import { getContrastRowPose } from "./getContrastRowPose";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { useContrastRowPresentation } from "./useContrastRowPresentation";

const WRAPPING = {
  anchor: "middle",
  breakLongWords: true,
  normalizeWhitespace: true,
} as const;

type Presentation = ReturnType<typeof useContrastRowPresentation>;
type Result = Presentation["labels"][number] &
  typeof WRAPPING & { maxLines: number; fit: TextFitHint };
type FitPose = ReturnType<typeof getContrastAlternativePose> & { rise: number };
const LOOP_FRAMES = Array.from({ length: STOCK_LOOP_FRAMES }, (_, frame) => {
  return frame;
});

function _getVisiblePoses({
  frames,
  stagger,
  motion,
}: Readonly<{
  frames: readonly number[];
  stagger: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): FitPose[] {
  const poses = new Map<string, FitPose>();
  frames.forEach((frame) => {
    const row = getContrastRowPose(frame, stagger, motion);
    if (row.entrance > 0) {
      const panel = getContrastAlternativePose(frame, motion);
      const key = `${row.rise}:${panel.opacity > 0 ? panel.leftSlide : "hidden"}`;
      poses.set(key, { ...panel, rise: row.rise });
    }
  });
  return [...poses.values()];
}

function _intersect({
  first,
  second,
}: Readonly<{
  first: StockTextRectangle;
  second: StockTextRectangle;
}>): StockTextRectangle {
  const x = Math.max(first.x, second.x);
  const y = Math.max(first.y, second.y);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  return { x, y, width: right - x, height: bottom - y };
}

function _getCriterionBounds({
  slot,
  poses,
  panelIndex,
  radius,
}: Readonly<{
  slot: WrappedTextSlot;
  poses: readonly FitPose[];
  panelIndex: number;
  radius: number;
}>): StockTextRectangle {
  const panel = getAlternativePanel(panelIndex, radius);
  const boundsByRise = new Map<number, StockTextRectangle>();
  return poses.reduce<StockTextRectangle>((bounds, pose) => {
    const canvas = { ...STOCK_TEXT_CANVAS, y: -pose.rise };
    const clipped = _intersect({ first: bounds, second: canvas });
    if (pose.opacity <= 0) {
      return clipped;
    }
    let panelBounds = boundsByRise.get(pose.rise);
    if (!panelBounds) {
      const container = getAlternativePanelContainer(panel, pose.rise);
      panelBounds = withContainer({ slot, container }).availableBounds!;
      boundsByRise.set(pose.rise, panelBounds);
    }
    const slide = panelIndex ? pose.rightSlide : pose.leftSlide;
    return _intersect({
      first: clipped,
      second: { ...panelBounds, x: panelBounds.x + slide },
    });
  }, STOCK_TEXT_CANVAS);
}

/**
 * Gives ContrastRow its label budgets at the painted pose. Preflight intersects
 * the boxes from every visible integer pose, including between render samples.
 */
export function useContrastRowLabelFits(
  index: number,
  presentation: Readonly<Presentation>,
): Result[] {
  const collector = useTextFitCollector();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { frame, labels, stagger, tokens } = presentation;
  const radius = scales.corner(tokens.corner.panel);
  const poses = _getVisiblePoses({
    frames: collector ? LOOP_FRAMES : [frame],
    stagger,
    motion,
  });
  return labels.map((label) => {
    const { field } = label;
    const maxLines =
      field === "label"
        ? CONTRAST_LABEL_TEXT.maxLines
        : CONTRAST_VALUE_TEXT.maxLines;
    const options = { ...label, ...WRAPPING, maxLines };
    const fit = {
      slotId: `criteria.${index}.${field}`,
      fieldPath: ["criteria", index, field],
    };
    if (field === "label") {
      return { ...options, fit };
    }
    const slot = getWrappedSlotFromHint({
      ...options,
      item: "paired-contrast",
      role: tokens.text.graphic.data,
      tokenPath: "text.graphic.data",
      hint: fit,
    });
    const bounds = _getCriterionBounds({
      slot,
      poses,
      radius,
      panelIndex: Number(field === "rightText"),
    });
    return { ...options, fit: { ...fit, bounds } };
  });
}
