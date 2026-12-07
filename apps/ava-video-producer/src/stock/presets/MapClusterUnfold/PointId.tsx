import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Pick<TextFitHint, "bounds" | "unsupportedGeometry"> & {
  value: string;
  x: number;
  y: number;
  index: number;
};

/** Measures each literal member ID at its baseline in `PointRoster`. */
export function PointId({
  value,
  x,
  y,
  index,
  bounds,
  unsupportedGeometry,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const slot = getLiteralDataTextSlot({
    theme,
    item: "map-cluster-unfold",
    slotId: `points.${index}.id`,
    fieldPath: ["points", index, "id"],
    text: value,
    x,
    y,
    width: 312,
    availableBounds: bounds,
    unsupportedGeometry,
  });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured) {
    return null;
  }
  return measured.profile === "classic" ? (
    <LiteralDataText {...{ value, x, y }} />
  ) : (
    <GenericLiteralDataText
      {...{ value, x, y }}
      highlight={color.highlight}
      role={slot.role}
      style={{ ...measured.style, textTransform: "none" }}
      run={measured.layout.lines[0]?.run}
      slotId={slot.slotId}
    />
  );
}
