import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  WIDE_TABLE_ITEM,
  WIDE_UNIT_HALF_STROKE,
  createWideTableNeighbor,
  getWideTableSlotDiagnostic,
  type WideTableFramePose,
} from "../WideTableToObservationsTextGeometry";
import {
  getWideTableStaticSpecs,
  type WideTableStaticSpec,
} from "./getWideTableStaticSpecs";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { WideTableBuildContext } from "./getWideTableStripEntries";

type RawStaticEntry = { spec: WideTableStaticSpec; slot: WrappedTextSlot };

function _getStripCardObstacles(
  timeline: readonly WideTableFramePose[],
  isVisible: (pose: Readonly<WideTableFramePose>) => boolean,
): StockObstacleBox[] {
  return timeline.filter(isVisible).flatMap((pose) => {
    return pose.strips
      .filter((strip) => {
        return strip.visible;
      })
      .map((strip) => {
        return {
          xMin: strip.x - WIDE_UNIT_HALF_STROKE,
          xMax: strip.x + strip.width + WIDE_UNIT_HALF_STROKE,
          yMin: strip.y - 22 - WIDE_UNIT_HALF_STROKE,
          yMax: strip.y + 54 + WIDE_UNIT_HALF_STROKE,
        };
      });
  });
}

function _getGroupLineBoxes(
  entries: readonly RawStaticEntry[],
  group: WideTableStaticSpec["group"],
): StockObstacleBox[] {
  return entries
    .filter(({ spec }) => {
      return spec.group === group;
    })
    .flatMap(({ slot }) => {
      return getStockSlotLineBounds(slot);
    });
}

function _finalizeStaticEntry(
  context: Readonly<WideTableBuildContext>,
  entry: Readonly<RawStaticEntry>,
  crossPhaseBoxes: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { spec, slot } = entry;
  const obstacles = [
    ..._getStripCardObstacles(context.timeline, spec.isVisible),
    ...crossPhaseBoxes,
  ];
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getWideTableSlotDiagnostic({
      theme: context.theme,
      boxNeighbor:
        spec.group === "source" || spec.slotId === "ledger.omitted"
          ? createWideTableNeighbor("strip.card", "sketch.box")
          : undefined,
      motionNeighbor: createWideTableNeighbor(
        "table.reveal",
        "motion.reveal.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

/** Declares caption, column-heading, ledger, and source-guide slots. */
export function getWideTableCaptionAndGuideSlots(
  context: Readonly<WideTableBuildContext>,
): WrappedTextSlot[] {
  const entries: RawStaticEntry[] = getWideTableStaticSpecs(context).map(
    (spec) => {
      return {
        spec,
        slot: {
          ...getStockLabelSlot(
            context.theme,
            WIDE_TABLE_ITEM,
            spec.fieldPath,
            spec.text,
            spec.x,
            spec.y,
            spec.width,
            spec.fontSize,
            spec.maxLines,
          ),
          slotId: spec.slotId,
        },
      };
    },
  );
  const overlap = context.timeline.some((pose) => {
    return pose.sourceGuidesVisible && pose.ledgerHeadingsVisible;
  });
  const headingBoxes = overlap ? _getGroupLineBoxes(entries, "heading") : [];
  const sourceBoxes = overlap ? _getGroupLineBoxes(entries, "source") : [];
  return entries.map((entry) => {
    const cross =
      entry.spec.group === "heading"
        ? sourceBoxes
        : entry.spec.group === "source"
          ? headingBoxes
          : [];
    return _finalizeStaticEntry(context, entry, cross);
  });
}
