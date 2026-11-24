import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { BatchTextGeometry as geometry } from "./BatchTextGeometry";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./BatchRelease.schema";

type Context = StockTextSlotContext<Input>;
type SlotShape =
  | typeof geometry.intake
  | typeof geometry.destination
  | typeof geometry.boundary
  | typeof geometry.label
  | typeof geometry.release
  | typeof geometry.member;
type BatchMetrics = Readonly<{
  defaultHalfStroke: number;
  outlineHalfStroke: number;
  cellCorner: number;
}>;

function _getLabelSlot(
  context: Readonly<Context>,
  path: ReadonlyArray<string | number>,
  text: string,
  shape: Readonly<SlotShape>,
): WrappedTextSlot {
  return getStockLabelSlot(
    context.theme,
    "batch-release",
    path,
    text,
    shape.x,
    shape.y,
    shape.width,
    shape.fontSize,
    shape.maxLines,
  );
}

function _getRoundedInset(
  slot: WrappedTextSlot,
  width: number,
  height: number,
  radius: number,
  stroke: number,
): number {
  const paint = getStockTextPaint(slot);
  const radiusX = Math.min(radius, width / 2);
  const radiusY = Math.min(radius, height / 2);
  const minimum = paint ? paint.yMin - stroke : 0;
  const maximum = paint ? paint.yMax + stroke : height;
  const distance =
    paint && minimum >= 0 && maximum <= height
      ? Math.min(
          radiusY,
          Math.max(0, radiusY - minimum, radiusY - (height - maximum)),
        )
      : 0;
  return radiusY > 0
    ? Math.ceil(radiusX * (1 - Math.sqrt(1 - (distance / radiusY) ** 2)) * 64) /
        64
    : 0;
}

function _getRoughGeometry(
  context: Readonly<Context>,
  options: Readonly<{ shape?: TextSlotIdentity; box?: TextSlotIdentity }>,
): Partial<WrappedTextSlot> {
  if (options.shape && context.theme.semantic.sketch.shape.roughness) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedGeometryField: "sketch.shape",
      unsupportedNeighbors: [options.shape],
    };
  }
  if (options.box && context.theme.semantic.sketch.box.roughness) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedGeometryField: "sketch.box",
      unsupportedNeighbors: [options.box],
    };
  }
  return {};
}

function _getBoundaryHeadingSlot(
  context: Readonly<Context>,
  envelopeTop: number,
): WrappedTextSlot {
  return {
    ..._getLabelSlot(
      context,
      ["boundaryLabel"],
      context.input.boundaryLabel,
      geometry.boundary,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: geometry.canvas.width,
      height: Math.min(geometry.boundaryLineY, envelopeTop),
    },
    ..._getRoughGeometry(context, {
      shape: {
        item: "batch-release",
        slotId: "dispatchBoundary",
        fieldPath: ["boundaryLabel"],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

function _getHeadingSlots(
  context: Readonly<Context>,
  defaultHalfStroke: number,
): readonly TextSlot[] {
  const { input } = context;
  const envelopeTop = geometry.envelope.startY - defaultHalfStroke;
  const availableBounds = {
    x: 0,
    y: 0,
    width: geometry.canvas.width,
    height: Math.min(geometry.canvas.height, envelopeTop),
  };
  const intake = _getLabelSlot(
    context,
    ["intakeLabel"],
    input.intakeLabel,
    geometry.intake,
  );
  const destination = _getLabelSlot(
    context,
    ["destinationLabel"],
    input.destinationLabel,
    geometry.destination,
  );
  return withStockTextClearance(
    [
      { ...intake, availableBounds },
      { ...destination, availableBounds },
      _getBoundaryHeadingSlot(context, envelopeTop),
    ],
    [
      {
        slotId: "intakeLabel",
        below: ["boundaryLabel"],
        right: ["destinationLabel"],
      },
      {
        slotId: "destinationLabel",
        below: ["boundaryLabel"],
        left: ["intakeLabel"],
      },
      { slotId: "boundaryLabel", above: ["intakeLabel", "destinationLabel"] },
    ],
  );
}

function _getEnvelopeLabelSlot(
  context: Readonly<Context>,
  label: string,
  index: number,
  metrics: BatchMetrics,
  frameNeighbor: TextSlotIdentity,
): WrappedTextSlot {
  return {
    ..._getLabelSlot(
      context,
      ["batches", index, "label"],
      label,
      geometry.label,
    ),
    availableBounds: {
      x: metrics.defaultHalfStroke,
      y: metrics.defaultHalfStroke,
      width: geometry.envelope.width - 2 * metrics.defaultHalfStroke,
      height:
        geometry.envelope.memberY -
        metrics.outlineHalfStroke -
        metrics.defaultHalfStroke,
    },
    ..._getRoughGeometry(context, {
      shape: frameNeighbor,
      box: {
        item: "batch-release",
        slotId: `batches.${index}.items.0.box`,
        fieldPath: ["batches", index, "items", 0],
        tokenPath: "sketch.box",
      },
    }),
  };
}

function _getReleaseCaptionSlot(
  context: Readonly<Context>,
  index: number,
  defaultHalfStroke: number,
  frameNeighbor: TextSlotIdentity,
): WrappedTextSlot {
  const envelopeY =
    geometry.envelope.startY + index * geometry.envelope.strideY;
  const top = geometry.envelope.height + defaultHalfStroke;
  const bottom =
    index + 1 < context.input.batches.length
      ? geometry.envelope.strideY - defaultHalfStroke
      : geometry.canvas.height - envelopeY;
  return {
    ..._getLabelSlot(
      context,
      ["releaseLabel"],
      context.input.releaseLabel,
      geometry.release,
    ),
    slotId: `batches.${index}.releaseLabel`,
    availableBounds: {
      x: 0,
      y: top,
      width: geometry.envelope.width,
      height: bottom - top,
    },
    ..._getRoughGeometry(context, { shape: frameNeighbor }),
  };
}

function _getItemLabelSlot(
  context: Readonly<Context>,
  batchIndex: number,
  itemIndex: number,
  label: string,
  metrics: BatchMetrics,
): WrappedTextSlot {
  const slot = _getLabelSlot(
    context,
    ["batches", batchIndex, "items", itemIndex, "label"],
    label,
    geometry.member,
  );
  const inset =
    metrics.outlineHalfStroke +
    _getRoundedInset(
      slot,
      geometry.envelope.memberWidth,
      geometry.envelope.memberHeight,
      metrics.cellCorner,
      metrics.outlineHalfStroke,
    );
  return {
    ...slot,
    availableBounds: {
      x: inset,
      y: metrics.outlineHalfStroke,
      width: geometry.envelope.memberWidth - 2 * inset,
      height: geometry.envelope.memberHeight - 2 * metrics.outlineHalfStroke,
    },
    ..._getRoughGeometry(context, {
      box: {
        item: "batch-release",
        slotId: `batches.${batchIndex}.items.${itemIndex}.box`,
        fieldPath: ["batches", batchIndex, "items", itemIndex],
        tokenPath: "sketch.box",
      },
    }),
  };
}

function _getEnvelopeSlots(
  context: Readonly<Context>,
  batch: Input["batches"][number],
  index: number,
  metrics: BatchMetrics,
): WrappedTextSlot[] {
  const frameNeighbor: TextSlotIdentity = {
    item: "batch-release",
    slotId: `batches.${index}.frame`,
    fieldPath: ["batches", index],
    tokenPath: "sketch.shape",
  };
  return [
    _getEnvelopeLabelSlot(context, batch.label, index, metrics, frameNeighbor),
    _getReleaseCaptionSlot(
      context,
      index,
      metrics.defaultHalfStroke,
      frameNeighbor,
    ),
    ...(context.input.showItemLabels
      ? batch.items.map((item, itemIndex) => {
          return _getItemLabelSlot(
            context,
            index,
            itemIndex,
            item.label,
            metrics,
          );
        })
      : []),
  ];
}

/**
 * Declares every enabled BatchRelease text slot in its fixed or travelling
 * frame for `batchReleaseContract` and `BatchRelease`.
 */
export function getBatchTextSlots(
  context: Readonly<Context>,
): readonly TextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(context.theme.semantic);
  const metrics: BatchMetrics = {
    defaultHalfStroke: scales.stroke(context.theme.semantic.stroke.default) / 2,
    outlineHalfStroke: scales.stroke(context.theme.semantic.stroke.outline) / 2,
    cellCorner: scales.corner(context.theme.semantic.corner.cell),
  };
  return [
    ..._getHeadingSlots(context, metrics.defaultHalfStroke),
    ...context.input.batches.flatMap((batch, index) => {
      return _getEnvelopeSlots(context, batch, index, metrics);
    }),
  ];
}
