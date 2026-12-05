import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  index: number;
  field: "observed" | "expected";
  container: TextFitContainer;
  offset?: { x: number; y: number };
  color?: string;
};

function _getSlot(
  { value, x, y, index, field, container, offset }: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
) {
  const move = offset ?? { x: 0, y: 0 };
  return withContainer({
    slot: getLiteralDataTextSlot({
      theme,
      item: "expectation-overlay-check",
      slotId: `tests.${index}.${field}`,
      fieldPath: ["tests", index, field],
      text: value,
      x: x + move.x,
      y: y + move.y,
      width: container.width,
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-pill"
        : undefined,
    }),
    container: {
      ...container,
      left: container.left + move.x,
      top: container.top + move.y,
    },
  });
}

/** Measures the sheet value at its pose and paints in local coordinates. */
export function StationLiteralValue(props: Readonly<Props>): ReactNode {
  const { value, x, y, color } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const collector = useTextFitCollector();
  const slot = _getSlot(props, theme);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <LiteralDataText {...{ value, x, y, color }} />
  ) : (
    <GenericLiteralDataText
      {...{ value, x, y, color }}
      highlight={tokens.color.highlight}
      role={slot.role}
      style={{ ...fitted.style, textTransform: "none" }}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    />
  );
}
