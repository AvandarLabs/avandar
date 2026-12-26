import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMN, VALUE_INSET } from "./evidenceLayout.constants";
import { VALUE_ROOM, type ValueType } from "./useValueType";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
  /** The upper left corner of the cell it stands in. */
  cell: Readonly<{ x: number; y: number }>;
  type: Readonly<ValueType>;
  isCopy?: boolean;
};

/** The value as the theme sets exact data, and never outside its cell. */
function useValueSlot({
  value,
  index,
  cell,
  type: { fontSize, baseline },
  isCopy,
}: Readonly<Props>) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slot = getLiteralDataTextSlot({
    theme,
    item: "late-type-evidence",
    slotId: `values.${index}.${isCopy ? "output" : "source"}`,
    fieldPath: ["values", index],
    text: value,
    x: cell.x + VALUE_INSET,
    y: cell.y + baseline,
    width: COLUMN.width - 1,
    availableBounds: {
      x: cell.x + 0.5,
      y: cell.y + 0.5,
      width: COLUMN.width - 1,
      height: COLUMN.height - 1,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
  });
  // Letters are set apart only as far as the whole value stays in its cell.
  const free = VALUE_ROOM / fontSize / value.length - 1;
  const letterSpacing =
    slot.role.letterSpacing && Math.min(slot.role.letterSpacing, free);
  return {
    slot: {
      ...slot,
      fontSize,
      role: { ...slot.role, fontSize, letterSpacing },
    },
    scale: fontSize / slot.fontSize,
  };
}

/** A value inside its cell, letter by letter as it was typed. */
export function EvidenceLiteralValue(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { slot, scale } = useValueSlot(props);
  const fitted = measureSlotForPaint({ collector, slot });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so its values are scaled. Measured fonts are painted as measured. */
  return fitted?.profile === "classic" && scale < 1 ? (
    <g transform={`translate(${slot.x} ${slot.y}) scale(${scale})`}>
      <PaintedLiteralDataText fitted={fitted} position={{ x: 0, y: 0 }} />
    </g>
  ) : (
    <PaintedLiteralDataText fitted={fitted} />
  );
}
