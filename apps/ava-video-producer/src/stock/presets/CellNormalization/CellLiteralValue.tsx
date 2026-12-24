import { PaintedSvgText } from "../../graphics-common/PaintedSvgText/PaintedSvgText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL_ARIAL_ADVANCES } from "./cellArialAdvances";
import { getCellDisplayValue } from "./cellWhitespace";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { getCleanupEditRanges } from "./getCleanupEditRanges";
import type { ReactNode } from "react";

// Native Arial uses the same unkerned advances as the mark geometry.
const NATIVE_TEXT_STYLE = {
  fontKerning: "none",
  fontVariantLigatures: "none",
} as const;
const VALUE_ASCENT_ROOM = 17;
const CONSERVATIVE_ASCENT_RATIO = 0.9;

type Props = {
  value: string;
  fit: MeasuredSvgTextFit;
  offset: RowTextPlacement["offset"];
  x: number;
  y: number;
  showWhitespace: boolean;
  color?: string;
  measureOnly?: boolean;
  mark?: { ranges: ReturnType<typeof getCleanupEditRanges>; color: string };
};

function _getMeasuredRun(layout: StockTextLayout) {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Only a curated run carries measured glyph advances. */
  return layout.profile === "generic" ? layout.layout.lines[0]?.run : undefined;
}

function _getNativeArialAdvances(
  slot: StockTextLayout["slot"],
): number[] | undefined {
  if (slot.role.fontId !== "arial" || Number(slot.role.fontWeight) !== 400) {
    return undefined;
  }
  const widths = Array.from(slot.text, (character) => {
    return CELL_ARIAL_ADVANCES[character];
  });
  if (
    widths.some((units) => {
      return units === undefined;
    })
  ) {
    return undefined;
  }
  const advances = [0];
  widths.forEach((units) => {
    advances.push(advances[advances.length - 1] + (units ?? 0) * slot.fontSize);
  });
  return advances;
}

function _getMarkSpans({
  layout,
  ranges,
}: Readonly<{
  layout: StockTextLayout;
  ranges: NonNullable<Props["mark"]>["ranges"];
}>) {
  if (!ranges?.length) {
    return undefined;
  }
  const run = _getMeasuredRun(layout);
  if (run) {
    if (
      run.graphemes.length !== layout.slot.text.length ||
      run.graphemes.some(({ start, end }, index) => {
        return start !== index || end !== start + 1;
      })
    ) {
      return undefined;
    }
    return ranges.map(({ start, end }) => {
      return {
        left: run.graphemes[start].x,
        right: run.graphemes[end]?.x ?? run.advance,
      };
    });
  }
  const advances = _getNativeArialAdvances(layout.slot);
  if (!advances) {
    return undefined;
  }
  return ranges.map(({ start, end }) => {
    return { left: advances[start], right: advances[end] };
  });
}

function _getOffsetSlot({
  slot,
  offset,
}: Readonly<{
  slot: ReturnType<typeof getSingleLineSlotFromHint>;
  offset: Props["offset"];
}>) {
  const bounds = slot.availableBounds;
  return {
    ...slot,
    x: slot.x + offset.x,
    y: slot.y + offset.y,
    availableBounds: bounds && {
      ...bounds,
      x: bounds.x + offset.x,
      y: bounds.y + offset.y,
    },
  };
}

function _getLiteralRole(
  role: StockTextLayout["slot"]["role"],
): StockTextLayout["slot"]["role"] {
  return {
    ...role,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function useCellLayout({
  value,
  fit,
  offset,
  x,
  y,
  showWhitespace,
}: Readonly<
  Pick<Props, "value" | "fit" | "offset" | "x" | "y" | "showWhitespace">
>) {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const collector = useTextFitCollector();
  const role = tokens.text.graphic.value;
  // Values share a fixed baseline with the inline original and the edit notes.
  const fontSize = Math.min(
    role.fontSize,
    VALUE_ASCENT_ROOM / CONSERVATIVE_ASCENT_RATIO,
  );
  const slot = getSingleLineSlotFromHint({
    item: collector?.item ?? "stock-graphic",
    tokenPath: "text.graphic.value",
    role: _getLiteralRole(role),
    text: getCellDisplayValue(value, showWhitespace),
    fontSize,
    x,
    y,
    hint: {
      ...fit,
      unsupportedGeometry: tokens.sketch.box.roughness
        ? "rough-box"
        : fit.unsupportedGeometry,
      classicValidation: { policy: "unbounded", allowParagraphs: true },
    },
  });
  const layout = measureSlotForPaint({
    collector,
    slot: _getOffsetSlot({ slot, offset }),
  });
  return {
    layout,
    fontSize,
    role,
    markOpacity: atomic.opacity["30"],
  };
}

type CellMarkProps = {
  layout: StockTextLayout;
  mark: NonNullable<Props["mark"]>;
  x: number;
  y: number;
  fontSize: number;
  markOpacity: number;
};

function _renderCellMark({
  layout,
  mark,
  x,
  y,
  fontSize,
  markOpacity,
}: Readonly<CellMarkProps>): ReactNode {
  const spans = _getMarkSpans({ layout, ranges: mark.ranges });
  return (
    <g
      data-change-mark={spans ? "range" : "cell"}
      fill={mark.color}
      opacity={markOpacity}
    >
      {(spans ?? [{ left: -6, right: 376 }]).map(({ left, right }) => {
        return (
          <rect
            key={left}
            x={x + left}
            y={y - fontSize}
            width={right - left}
            height={fontSize * 1.25}
          />
        );
      })}
    </g>
  );
}

/** Paints an intact cell run with optional measured marks behind the glyphs. */
export function CellLiteralValue(props: Readonly<Props>): ReactNode {
  const { value, x, y, color, measureOnly, mark } = props;
  const { layout, fontSize, role, markOpacity } = useCellLayout(props);
  if (measureOnly || !layout) {
    return null;
  }

  const presentation = {
    fill: color ?? role.color,
    ariaLabel: value,
    xmlSpace: "preserve",
  };
  return (
    <>
      {mark
        ? _renderCellMark({ layout, mark, x, y, fontSize, markOpacity })
        : undefined}
      <PaintedSvgText fitted={layout} position={{ x, y }} {...presentation}>
        <text
          style={NATIVE_TEXT_STYLE}
          aria-label={value}
          x={x}
          y={y}
          fontSize={fontSize}
          fontFamily={role.fontFamily}
          fontWeight={role.fontWeight}
          xmlSpace="preserve"
          fill={presentation.fill}
        >
          {layout.slot.text}
        </text>
      </PaintedSvgText>
    </>
  );
}
