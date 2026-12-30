import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCellDisplayValue } from "../getCellDisplayValue";
import { type CellMarkRanges, CellMark } from "./CellMark";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MeasuredSvgTextFit } from "../../../graphics-common/MeasuredSvgText";
import type { RowTextPlacement } from "../CellNormalizationShared.types";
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
  mark?: CellMarkRanges;
};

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
      {mark ? (
        <CellMark {...{ layout, mark, x, y, fontSize, markOpacity }} />
      ) : undefined}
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
