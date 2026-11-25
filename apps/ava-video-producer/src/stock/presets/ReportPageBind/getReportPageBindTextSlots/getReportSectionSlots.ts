import {
  getStockLabelSlot,
  getStockRawSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  REPORT_ITEM,
  REPORT_PAPER_WIDTH,
  createReportNeighbor,
  getReportPagePoseFromTheme,
  getReportSlotDiagnostic,
  type ReportPagePose,
  type ReportThemeMetrics,
} from "../ReportPageBindTextGeometry";
import {
  getReportSectionCanvasBounds,
  getReportSectionExternalBottom,
  getReportSectionSlotBounds,
} from "./getReportSectionBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReportPageBind.schema";

type SectionSharedContext = {
  theme: ResolvedVideoTheme;
  index: number;
  settled: Readonly<ReportPagePose>;
  canvasBounds: StockTextRectangle;
  externalBottom: number;
  metrics: ReportThemeMetrics;
  diagnostic: ReturnType<typeof getReportSlotDiagnostic>;
};

function _createSectionPageNumberSlot(
  context: Readonly<SectionSharedContext>,
): SingleLineTextSlot {
  const { theme, index, settled, canvasBounds, externalBottom, metrics } =
    context;
  const baseSlot = getStockRawSlot(theme, {
    item: REPORT_ITEM,
    slotId: `sections.${index}.pageNumber`,
    fieldPath: ["sections", index, "pageNumber"],
    text: String(index + 1),
    x: settled.x - 4,
    y: settled.y + 112,
    width: REPORT_PAPER_WIDTH,
    anchor: "middle",
    nativeAttributes: true,
  });
  const availableBounds = getReportSectionSlotBounds({
    slot: baseSlot,
    settled,
    canvasBounds,
    externalBottom,
    metrics,
    sideOfBar: "left",
  });
  return {
    ...baseSlot,
    width: availableBounds.width,
    availableBounds,
    ...context.diagnostic,
  };
}

function _createSectionLabelSlot(
  context: Readonly<SectionSharedContext>,
  spec: Readonly<{
    field: "heading" | "body";
    text: string;
    yOffset: number;
    fontSize: 14 | 18;
    maxLines: number;
  }>,
): WrappedTextSlot {
  const { theme, index, settled, canvasBounds, externalBottom, metrics } =
    context;
  const base = getStockLabelSlot(
    theme,
    REPORT_ITEM,
    ["sections", index, spec.field],
    spec.text,
    settled.x + 20,
    settled.y + spec.yOffset,
    744,
    spec.fontSize,
    spec.maxLines,
  );
  return {
    ...base,
    availableBounds: getReportSectionSlotBounds({
      slot: base,
      settled,
      canvasBounds,
      externalBottom,
      metrics,
      sideOfBar: "right",
    }),
    ...context.diagnostic,
  };
}

function _createSectionCopySlots(
  context: Readonly<SectionSharedContext>,
  section: Readonly<Input["sections"][number]>,
): readonly TextSlot[] {
  const headingSlot = _createSectionLabelSlot(context, {
    field: "heading",
    text: section.heading,
    yOffset: 22,
    fontSize: 18,
    maxLines: 2,
  });
  const bodySlot = _createSectionLabelSlot(context, {
    field: "body",
    text: section.body,
    yOffset: 54,
    fontSize: 14,
    maxLines: 4,
  });
  return withStockTextClearance(
    [headingSlot, bodySlot],
    [
      { slotId: headingSlot.slotId, below: [bodySlot.slotId] },
      { slotId: bodySlot.slotId, above: [headingSlot.slotId] },
    ],
  );
}

function _createOneSectionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: ReportThemeMetrics,
  index: number,
): TextSlot[] {
  const settled = getReportPagePoseFromTheme(input, theme, index, 179);
  const context: SectionSharedContext = {
    theme,
    index,
    settled,
    canvasBounds: getReportSectionCanvasBounds(input, theme, index, settled),
    externalBottom: getReportSectionExternalBottom(
      input,
      theme,
      index,
      settled,
    ),
    metrics,
    diagnostic: getReportSlotDiagnostic({
      theme,
      boxNeighbor: createReportNeighbor(
        `sections.${index}.paper`,
        "sketch.box",
      ),
      shapeNeighbor: createReportNeighbor(
        `sections.${index}.accentBar`,
        "sketch.shape",
      ),
      motionNeighbor: createReportNeighbor(
        `sections.${index}.bind`,
        "motion.travel.easing",
      ),
    }),
  };
  const copySlots = _createSectionCopySlots(context, input.sections[index]);
  if (!input.showPageNumbers) {
    return [...copySlots];
  }
  return [...copySlots, _createSectionPageNumberSlot(context)];
}

/**
 * Declares every section's heading, body, and optional page-number slot for
 * `getReportPageBindTextSlots`.
 */
export function getReportSectionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: ReportThemeMetrics,
): TextSlot[] {
  return input.sections.flatMap((_section, index) => {
    return _createOneSectionSlots(input, theme, metrics, index);
  });
}
