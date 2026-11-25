import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";

type WitnessMetrics = {
  text: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  width: number;
  height: number;
  lineCount: number;
};

function _measureCandidate(
  baseSlot: WrappedTextSlot,
  text: string,
):
  | { kind: "classic" }
  | { kind: "fail"; text: string }
  | { kind: "pass"; metrics: WitnessMetrics } {
  const candidate: WrappedTextSlot = {
    ...baseSlot,
    text,
    envelopeTexts: undefined,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  };
  const measured = getStockTextLayoutFromSlot(candidate);
  if (!measured.ok) {
    return { kind: "fail", text };
  }
  if (measured.value.profile === "classic") {
    return { kind: "classic" };
  }
  const paint = getStockTextPaint(candidate);
  return {
    kind: "pass",
    metrics: {
      text,
      xMin: paint?.xMin ?? baseSlot.x,
      xMax: paint?.xMax ?? baseSlot.x,
      yMin: paint?.yMin ?? baseSlot.y,
      yMax: paint?.yMax ?? baseSlot.y,
      width: measured.value.width,
      height: measured.value.height,
      lineCount: measured.value.layout.lines.length,
    },
  };
}

function _pickExtreme(
  items: readonly WitnessMetrics[],
  score: (item: WitnessMetrics) => number,
): string {
  return items.reduce((best, item) => {
    return score(item) > score(best) ? item : best;
  }).text;
}

function _getExtremeWitnesses(passing: readonly WitnessMetrics[]): string[] {
  if (passing.length === 0) {
    return [];
  }
  return [
    _pickExtreme(passing, (item) => {
      return -item.xMin;
    }),
    _pickExtreme(passing, (item) => {
      return item.xMax;
    }),
    _pickExtreme(passing, (item) => {
      return -item.yMin;
    }),
    _pickExtreme(passing, (item) => {
      return item.yMax;
    }),
    _pickExtreme(passing, (item) => {
      return item.width;
    }),
    _pickExtreme(passing, (item) => {
      return item.height;
    }),
    _pickExtreme(passing, (item) => {
      return item.lineCount;
    }),
  ];
}

/**
 * Selects a compact, frame-invariant dominating witness subset (`<= 10` items)
 * covering every distinct formatted numeric string produced across all 180
 * frames of `linked-parameter-rehearsal`.
 */
export function getRehearsalValueEnvelopeTexts(
  baseSlot: WrappedTextSlot,
  frameTexts: readonly string[],
): string[] | undefined {
  const uniqueTexts = [...new Set([baseSlot.text, ...frameTexts])];
  const measured = uniqueTexts.map((text) => {
    return _measureCandidate(baseSlot, text);
  });
  if (
    measured.some((item) => {
      return item.kind === "classic";
    })
  ) {
    return undefined;
  }
  const firstFailure = measured.find((item) => {
    return item.kind === "fail";
  });
  const passing = measured.flatMap((item) => {
    return item.kind === "pass" ? [item.metrics] : [];
  });
  return [
    ...new Set([
      baseSlot.text,
      ...(firstFailure && firstFailure.kind === "fail"
        ? [firstFailure.text]
        : []),
      ..._getExtremeWitnesses(passing),
    ]),
  ];
}
