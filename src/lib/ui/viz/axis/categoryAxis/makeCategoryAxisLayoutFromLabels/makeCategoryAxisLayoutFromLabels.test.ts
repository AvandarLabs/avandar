import { describe, expect, it, vi } from "vitest";
import { makeCategoryAxisLayoutFromLabels } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisLayoutFromLabels/makeCategoryAxisLayoutFromLabels";
import type {
  CategoryAxisLayout,
  PlotGeometry,
} from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";

type LayoutOptions = Parameters<typeof makeCategoryAxisLayoutFromLabels>[0];

const CHAR_WIDTH = 6;
const LINE_PITCH = 13;
const Y_AXIS_ROOM = 64;
const ROUNDING = 0.001;

const NAMES = [
  "Sumarse como aliado - En revisión",
  "Inscribirse como voluntario - En revisión",
  "Solicitar ayuda - En revisión",
  "Sumarse como aliado - Recibida",
  "Proponer un punto de acopio - Rechazada",
  "Otro",
];

const DATA_EXPLORER: PlotGeometry = {
  chartHeight: 536,
  plotLeft: 64,
  plotWidth: 1054,
};
const DASHBOARD_BLOCK: PlotGeometry = {
  chartHeight: 420,
  plotLeft: 64,
  plotWidth: 700,
};
const CHAT_CARD: PlotGeometry = {
  chartHeight: 260,
  plotLeft: 64,
  plotWidth: 396,
};

function _measureText(text: string): number {
  return text.length * CHAR_WIDTH;
}

function _makeNames(labelCount: number): string[] {
  return Array.from({ length: labelCount }, (_unused, index) => {
    return `${NAMES[index % NAMES.length]} ${index}`;
  });
}

function _makeLayout(options: Partial<LayoutOptions>): CategoryAxisLayout {
  return makeCategoryAxisLayoutFromLabels({
    labels: _makeNames(18),
    geometry: DATA_EXPLORER,
    slotType: "band",
    fixedAngle: undefined,
    isOrdered: false,
    measureText: _measureText,
    ...options,
  });
}

/** A drawn label: where its tick is, and how long its widest line is. */
type DrawnLabel = { tickX: number; width: number };

function _getDrawnLabels({
  layout,
  geometry,
  slotType,
}: Readonly<{
  layout: CategoryAxisLayout;
  geometry: PlotGeometry;
  slotType: LayoutOptions["slotType"];
}>): DrawnLabel[] {
  const labelCount = layout.labels.length;
  const { left, right } = layout.padding;
  const innerWidth = geometry.plotWidth - left - right;
  const isBand = slotType === "band" || labelCount === 1;
  const slotWidth = isBand
    ? innerWidth / labelCount
    : innerWidth / (labelCount - 1);
  return layout.labels
    .map(({ lines }, index) => {
      return {
        tickX:
          geometry.plotLeft +
          left +
          (isBand ? slotWidth / 2 : 0) +
          index * slotWidth,
        width: Math.max(...lines.map(_measureText)),
      };
    })
    .filter((_label, index) => {
      return index % layout.everyNth === 0;
    });
}

/** How far a label reaches left and right of its tick, and down the axis. */
function _getReach({
  angle,
  width,
}: Readonly<{ angle: number; width: number }>): {
  left: number;
  right: number;
  down: number;
} {
  if (angle === 0) {
    return { left: width / 2, right: width / 2, down: 0 };
  }
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const along = width * Math.cos(radians);
  const halfLine = (LINE_PITCH / 2) * Math.sin(radians);
  return {
    left: angle < 0 ? along + halfLine : halfLine,
    right: angle < 0 ? halfLine : along + halfLine,
    down: 14 + width * Math.sin(radians) + (LINE_PITCH / 2) * Math.cos(radians),
  };
}

function _doNeighborsOverlap({
  angle,
  first,
  second,
}: Readonly<{
  angle: number;
  first: DrawnLabel;
  second: DrawnLabel;
}>): boolean {
  const distance = second.tickX - first.tickX + ROUNDING;
  if (angle === 0) {
    return distance < (first.width + second.width) / 2;
  }
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const isClearSideBySide = distance * Math.sin(radians) >= LINE_PITCH;
  // Text ends at its tick when it slants up, and starts there otherwise.
  const { width } = angle < 0 ? second : first;
  return !isClearSideBySide && distance * Math.cos(radians) < width;
}

describe("makeCategoryAxisLayoutFromLabels: choosing a layout", () => {
  it("keeps labels flat when they all fit", () => {
    const layout = _makeLayout({ labels: ["Norte", "Sur", "Este"] });
    expect(layout).toMatchObject({ angle: 0, everyNth: 1, height: 30 });
    expect(layout.labels[0]).toEqual({
      fullText: "Norte",
      lines: ["Norte"],
      isShortened: false,
    });
  });

  it("wraps a few long names between words", () => {
    const layout = _makeLayout({
      labels: _makeNames(5),
      geometry: DASHBOARD_BLOCK,
    });
    expect(layout).toMatchObject({ angle: 0, everyNth: 1 });
    expect(layout.height).toBeGreaterThan(30);
    expect(layout.labels[2]?.lines.join(" ")).toBe(
      "Solicitar ayuda - En revisión 2",
    );
    expect(layout.labels[2]?.lines).toHaveLength(2);
  });

  it("slants many long names and draws every one", () => {
    const layout = _makeLayout({});
    expect(layout).toMatchObject({ angle: -45, everyNth: 1 });
  });

  it("shortens slanted names that are taller than a third of the chart", () => {
    const layout = _makeLayout({ geometry: CHAT_CARD });
    expect(layout.height).toBeLessThanOrEqual(CHAT_CARD.chartHeight / 3);
    expect(layout.labels[1]).toMatchObject({
      fullText: "Inscribirse como voluntario - En revisión 1",
      isShortened: true,
    });
  });

  it("skips labels evenly when slanted names would touch", () => {
    const layout = _makeLayout({ labels: _makeNames(200) });
    expect(layout.angle).toBe(-45);
    expect(layout.everyNth).toBe(4);
  });

  it("keeps ordered labels flat and skips them when crowded", () => {
    const labels = Array.from({ length: 60 }, (_unused, index) => {
      return `Sep ${index}`;
    });
    const layout = _makeLayout({ labels, isOrdered: true, slotType: "point" });
    expect(layout).toMatchObject({ angle: 0, height: 30 });
    expect(layout.everyNth).toBeGreaterThan(1);
    expect(
      layout.labels.some(({ isShortened }) => {
        return isShortened;
      }),
    ).toBe(false);
  });

  it("falls back to slanted in bounded measureText calls on a 10,000-word label", () => {
    const tenThousandWordLabel = Array.from({ length: 10_000 }, () => {
      return "word12";
    }).join(" ");
    const measureText = vi.fn(_measureText);
    const layout = _makeLayout({
      labels: [tenThousandWordLabel, "short"],
      geometry: { chartHeight: 420, plotLeft: 64, plotWidth: 120 },
      slotType: "band",
      measureText,
    });
    expect(layout.angle).toBe(-45);
    expect(measureText.mock.calls.length).toBeLessThan(100);
  });

  it("skips wrapping without extra calls when flat room is negative", () => {
    const tenThousandWordLabel = Array.from({ length: 10_000 }, () => {
      return "word12";
    }).join(" ");
    const labels = [tenThousandWordLabel, ..._makeNames(199)];
    const autoMeasure = vi.fn(_measureText);
    const slantedMeasure = vi.fn(_measureText);
    const layout = _makeLayout({
      labels,
      geometry: CHAT_CARD,
      slotType: "band",
      measureText: autoMeasure,
    });
    _makeLayout({
      labels,
      geometry: CHAT_CARD,
      slotType: "band",
      fixedAngle: -45,
      measureText: slantedMeasure,
    });
    expect(layout.angle).toBe(-45);
    expect(autoMeasure.mock.calls.length).toBe(
      slantedMeasure.mock.calls.length,
    );
  });
});

describe("makeCategoryAxisLayoutFromLabels: fixed angle", () => {
  it("uses the angle even when flat labels would fit", () => {
    const layout = _makeLayout({ labels: ["A", "B"], fixedAngle: 45 });
    expect(layout.angle).toBe(45);
  });

  it("limits the angle to a quarter turn", () => {
    expect(_makeLayout({ fixedAngle: -120 }).angle).toBe(-90);
  });

  it("keeps every label on one flat line at 0 degrees", () => {
    const layout = _makeLayout({ labels: _makeNames(5), fixedAngle: 0 });
    expect(layout).toMatchObject({ angle: 0, everyNth: 1, height: 30 });
    expect(layout.labels[0]?.isShortened).toBe(true);
  });

  it("skips labels at 0 degrees instead of cutting them to nothing", () => {
    const layout = _makeLayout({ labels: _makeNames(60), fixedAngle: 0 });
    expect(layout.everyNth).toBeGreaterThan(1);
    expect(layout.labels[0]?.lines[0]?.length).toBeGreaterThan(4);
  });

  it("applies to ordered labels too", () => {
    const layout = _makeLayout({
      labels: ["2024", "2025"],
      isOrdered: true,
      fixedAngle: -90,
    });
    expect(layout.angle).toBe(-90);
  });

  it("falls back to automatic layout when fixedAngle is NaN", () => {
    const layout = _makeLayout({ fixedAngle: Number.NaN });
    expect(layout.angle).toBe(-45);
    expect(Number.isFinite(layout.height)).toBe(true);
    expect(Number.isFinite(layout.everyNth)).toBe(true);
    expect(Number.isFinite(layout.padding.left)).toBe(true);
    expect(Number.isFinite(layout.padding.right)).toBe(true);
  });

  it("returns finite layout values when plotWidth is zero", () => {
    const zeroWidth: PlotGeometry = {
      chartHeight: 260,
      plotLeft: 64,
      plotWidth: 0,
    };
    [undefined, 0, -45].forEach((fixedAngle) => {
      const layout = _makeLayout({ geometry: zeroWidth, fixedAngle });
      expect(Number.isFinite(layout.angle)).toBe(true);
      expect(Number.isFinite(layout.height)).toBe(true);
      expect(Number.isInteger(layout.everyNth)).toBe(true);
      expect(layout.everyNth).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(layout.padding.left)).toBe(true);
      expect(Number.isFinite(layout.padding.right)).toBe(true);
    });
  });
});

describe("makeCategoryAxisLayoutFromLabels: labels always fit", () => {
  const geometries: PlotGeometry[] = [
    DATA_EXPLORER,
    CHAT_CARD,
    { chartHeight: 420, plotLeft: 0, plotWidth: 700 },
    { chartHeight: 180, plotLeft: 184, plotWidth: 220 },
  ];
  const cases = geometries.flatMap((geometry) => {
    return (["band", "point"] as const).flatMap((slotType) => {
      return [undefined, 0, 20, 45, 90, -10, -45, -90].flatMap((fixedAngle) => {
        return [false, true].map((isOrdered) => {
          return { geometry, slotType, fixedAngle, isOrdered };
        });
      });
    });
  });

  it.each(cases)(
    "with no label clipped or touching another: %j",
    ({ geometry, slotType, fixedAngle, isOrdered }) => {
      [1, 2, 3, 5, 8, 18, 54, 200, 500].forEach((labelCount) => {
        const labels = isOrdered
          ? Array.from({ length: labelCount }, (_unused, index) => {
              return `21 sept, ${index}`;
            })
          : _makeNames(labelCount);
        const layout = _makeLayout({
          labels,
          geometry,
          slotType,
          fixedAngle,
          isOrdered,
        });
        const { angle } = layout;
        const drawnLabels = _getDrawnLabels({ layout, geometry, slotType });
        const leftEdge = Math.max(0, geometry.plotLeft - Y_AXIS_ROOM);
        const rightEdge = geometry.plotLeft + geometry.plotWidth;

        drawnLabels.forEach(({ tickX, width }) => {
          const { left, right, down } = _getReach({ angle, width });
          expect(tickX - left).toBeGreaterThanOrEqual(leftEdge - ROUNDING);
          expect(tickX + right).toBeLessThanOrEqual(rightEdge + ROUNDING);
          expect(down).toBeLessThanOrEqual(layout.height);
        });
        drawnLabels.slice(1).forEach((second, index) => {
          const first = drawnLabels[index]!;
          expect(_doNeighborsOverlap({ angle, first, second })).toBe(false);
        });
        expect(layout.height).toBeLessThanOrEqual(
          Math.max(30, Math.min(160, geometry.chartHeight / 3)),
        );
      });
    },
  );
});
