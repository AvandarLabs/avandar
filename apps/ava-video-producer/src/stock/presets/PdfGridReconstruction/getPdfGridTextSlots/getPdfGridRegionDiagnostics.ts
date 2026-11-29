import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  createPdfGridNeighbor,
  getPdfGridUncertifiedStagger,
} from "../PdfGridTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfGridReconstruction.schema";

/** Unsupported geometry diagnostic fields shared across PDF grid slots. */
export type PdfGridDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type HeaderDiagnosticOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  isResult: boolean;
  columnIndex: number;
};

type CellDiagnosticOptions = HeaderDiagnosticOptions & {
  rowIndex: number;
};

function _getMotionDiagnostic(options: {
  input: Input;
  theme: ResolvedVideoTheme;
  isResult: boolean;
  includeEntrance: boolean;
  neighbor: TextSlotIdentity;
}): PdfGridDiagnostic | undefined {
  const { input, theme, isResult, includeEntrance, neighbor } = options;
  const hasReveal =
    input.signal === "ruling-lines" || input.signal === "whitespace";
  const kinds: Array<"reveal" | "travel" | "entrance"> = [
    ...(isResult
      ? (["travel"] as const)
      : includeEntrance
        ? (["entrance"] as const)
        : []),
    ...(hasReveal ? (["reveal"] as const) : []),
  ];
  const easingDiagnostic =
    kinds.length > 0
      ? getUncertifiedMotionEasingFromTheme({
          theme,
          kinds,
          neighbors: [neighbor],
        })
      : undefined;
  return (
    easingDiagnostic ??
    (isResult
      ? getPdfGridUncertifiedStagger({
          theme,
          columnCount: input.grid.columnLabels.length,
          neighbors: [neighbor],
        })
      : undefined)
  );
}

function _getCellShapeDiagnostic(
  input: Input,
  isResult: boolean,
  rowIndex: number,
  columnIndex: number,
): PdfGridDiagnostic | undefined {
  if (!isResult && input.signal === "ruling-lines") {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [
        createPdfGridNeighbor("evidence.rulingLines", "sketch.shape"),
      ],
    };
  }
  const touchesSourceLink =
    input.showSourceLinks &&
    ((!isResult && columnIndex === input.grid.columnLabels.length - 1) ||
      (isResult && columnIndex === 0));
  if (!touchesSourceLink) {
    return undefined;
  }
  return {
    unsupportedGeometry: "rough-shape",
    unsupportedNeighbors: [
      createPdfGridNeighbor(`sourceLinks.${rowIndex}`, "sketch.shape"),
    ],
  };
}

/**
 * Resolves rough-shape, rough-box, easing, and stagger diagnostics for one
 * header cell in `getPdfGridRegionSlots`.
 */
export function getPdfGridHeaderDiagnostic({
  input,
  theme,
  isResult,
  columnIndex,
}: Readonly<HeaderDiagnosticOptions>): PdfGridDiagnostic | undefined {
  const region = isResult ? "result" : "source";
  const boxNeighbor = createPdfGridNeighbor(
    `grid.${region}.columnLabels.${columnIndex}.box`,
    "sketch.box",
  );
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (
    !isResult &&
    input.signal === "ruling-lines" &&
    theme.semantic.sketch.shape.roughness > 0
  ) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [
        createPdfGridNeighbor("evidence.rulingLines", "sketch.shape"),
      ],
    };
  }
  return _getMotionDiagnostic({
    input,
    theme,
    isResult,
    includeEntrance: false,
    neighbor: boxNeighbor,
  });
}

/**
 * Resolves rough-shape, rough-box, easing, and stagger diagnostics for one
 * literal data cell in `getPdfGridRegionSlots`.
 */
export function getPdfGridCellDiagnostic({
  input,
  theme,
  isResult,
  rowIndex,
  columnIndex,
}: Readonly<CellDiagnosticOptions>): PdfGridDiagnostic | undefined {
  const region = isResult ? "result" : "source";
  const boxNeighbor = createPdfGridNeighbor(
    `grid.${region}.rows.${rowIndex}.cells.${columnIndex}.box`,
    "sketch.box",
  );
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  const shapeDiagnostic =
    theme.semantic.sketch.shape.roughness > 0
      ? _getCellShapeDiagnostic(input, isResult, rowIndex, columnIndex)
      : undefined;
  return (
    shapeDiagnostic ??
    _getMotionDiagnostic({
      input,
      theme,
      isResult,
      includeEntrance: true,
      neighbor: boxNeighbor,
    })
  );
}
