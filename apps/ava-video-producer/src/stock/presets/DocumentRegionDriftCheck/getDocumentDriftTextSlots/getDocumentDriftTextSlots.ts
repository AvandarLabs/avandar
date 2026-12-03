import { propEq } from "@avandar/utils";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { isDriftInputMatched } from "../DocumentDriftTextGeometry";
import { getDocumentDriftCaptionSlots } from "./getDocumentDriftCaptionSlots";
import { getDocumentDriftComparisonSlots } from "./getDocumentDriftComparisonSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DocumentRegionDriftCheck.schema";

type DocumentDriftSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _clampOrdinalStatusSlot(
  slot: TextSlot,
  statusId: "labels.matched" | "labels.review",
  ordinalYMax: number,
  statusYMin: number,
): TextSlot {
  if (slot.slotId === "current.detectorOrdinal" && slot.availableBounds) {
    const top = slot.availableBounds.y;
    const bottom = Math.min(top + slot.availableBounds.height, statusYMin);
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        height: Math.max(0.01, bottom - top),
      },
    };
  }
  if (slot.slotId === statusId && slot.availableBounds) {
    const bottom = slot.availableBounds.y + slot.availableBounds.height;
    const top = Math.max(slot.availableBounds.y, ordinalYMax);
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        y: top,
        height: Math.max(0.01, bottom - top),
      },
    };
  }
  return slot;
}

function _applyOrdinalStatusClearance(
  slots: readonly TextSlot[],
  statusId: "labels.matched" | "labels.review",
): TextSlot[] {
  const ordinalSlot = slots.find(propEq("slotId", "current.detectorOrdinal"));
  const statusSlot = slots.find((slot) => {
    return slot.slotId === statusId;
  });
  if (!ordinalSlot || !statusSlot || statusSlot.policy === "single-line") {
    return [...slots];
  }
  const ordinalPaint = getStockTextPaint(ordinalSlot);
  const statusPaint = getStockTextPaint(statusSlot);
  if (!ordinalPaint || !statusPaint) {
    return [...slots];
  }
  const overlapsX = getStockSlotLineBounds(statusSlot).some((line) => {
    return line.xMax > ordinalPaint.xMin && line.xMin < ordinalPaint.xMax;
  });
  if (!overlapsX) {
    return [...slots];
  }
  return slots.map((slot) => {
    return _clampOrdinalStatusSlot(
      slot,
      statusId,
      ordinalPaint.yMax,
      statusPaint.yMin,
    );
  });
}

function _buildTopRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.context",
      below: ["copy.source", "copy.result", "labels.saved", "labels.current"],
    },
    {
      slotId: "copy.source",
      above: ["copy.context"],
      below: ["labels.saved"],
      right: ["copy.result"],
    },
    {
      slotId: "copy.result",
      above: ["copy.context"],
      below: ["labels.current"],
      left: ["copy.source"],
    },
    {
      slotId: "labels.saved",
      above: ["copy.source", "copy.context"],
      right: ["labels.current"],
    },
    {
      slotId: "labels.current",
      above: ["copy.result", "copy.context"],
      left: ["labels.saved"],
    },
  ];
}

function _buildFooterRelations(
  statusId: "labels.matched" | "labels.review",
  ordinalTail: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: statusId,
      above: [
        "saved.fingerprint",
        "saved.header",
        "saved.page",
        "current.fingerprint",
        "current.header",
      ],
      below: ["labels.geometry"],
    },
    {
      slotId: "labels.geometry",
      above: [
        statusId,
        ...ordinalTail,
        "saved.fingerprint",
        "saved.header",
        "current.fingerprint",
        "current.header",
      ],
    },
  ];
}

function _buildSavedColumnRelations(
  statusId: "labels.matched" | "labels.review",
): StockTextNeighbors[] {
  return [
    {
      slotId: "saved.page",
      below: ["saved.header", "saved.fingerprint", statusId, "labels.geometry"],
    },
    {
      slotId: "saved.header",
      above: ["saved.page"],
      below: ["saved.fingerprint", statusId, "labels.geometry"],
    },
    {
      slotId: "saved.fingerprint",
      above: ["saved.header", "saved.page"],
      below: [statusId, "labels.geometry"],
    },
  ];
}

function _buildComparisonRelations(
  input: Readonly<Input>,
  statusId: "labels.matched" | "labels.review",
): StockTextNeighbors[] {
  const ordinalTail = input.showDetectorOrdinal
    ? ["current.detectorOrdinal"]
    : [];
  return [
    ..._buildSavedColumnRelations(statusId),
    {
      slotId: "current.header",
      below: [
        "current.fingerprint",
        ...ordinalTail,
        statusId,
        "labels.geometry",
      ],
    },
    {
      slotId: "current.fingerprint",
      above: ["current.header"],
      below: [...ordinalTail, statusId, "labels.geometry"],
    },
    ...(input.showDetectorOrdinal
      ? [
          {
            slotId: "current.detectorOrdinal",
            above: ["current.fingerprint", "current.header"],
            below: ["labels.geometry"],
          },
        ]
      : []),
    ..._buildFooterRelations(statusId, ordinalTail),
  ];
}

/**
 * Declares every `DocumentRegionDriftCheck` caption, page number, detector
 * ordinal, comparison tag, and review status text slot for
 * `documentRegionDriftCheckContract` and `DocumentRegionDriftCheck`.
 */
export function getDocumentDriftTextSlots({
  input,
  theme,
}: Readonly<DocumentDriftSlotContext>): readonly TextSlot[] {
  const statusId = isDriftInputMatched(input)
    ? "labels.matched"
    : "labels.review";
  const rawSlots: TextSlot[] = [
    ...getDocumentDriftCaptionSlots({ input, theme }),
    ...getDocumentDriftComparisonSlots({ input, theme }),
  ];
  const ordinalCleared = _applyOrdinalStatusClearance(rawSlots, statusId);
  return withStockTextClearance(ordinalCleared, [
    ..._buildTopRelations(),
    ..._buildComparisonRelations(input, statusId),
  ]);
}
