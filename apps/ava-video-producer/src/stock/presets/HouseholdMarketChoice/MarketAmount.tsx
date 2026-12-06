import { GenericText } from "../../graphics-common/GenericText";
import { getScalarTextFromChildren } from "../../graphics-common/getScalarTextFromChildren";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactElement, ReactNode, SVGProps } from "react";

type Props = {
  children: ReactElement<SVGProps<SVGTextElement>>;
  role: "secondary" | "value";
  fit: Pick<TextFitHint, "slotId" | "fieldPath" | "envelopeTexts">;
  localBounds?: StockTextRectangle;
  canvasOffset?: { x: number; y: number };
};

/** Fits a market amount with its numeric style at the current SVG pose. */
export function MarketAmount(props: Readonly<Props>): ReactNode {
  const { children, canvasOffset, fit, localBounds } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic[props.role];
  const native = children.props;
  const x = Number(native.x);
  const y = Number(native.y);
  const anchor =
    native.textAnchor === "end" || native.textAnchor === "middle"
      ? native.textAnchor
      : "start";
  const paintedRole = { ...role, alpha: 1, strokeWidth: undefined };
  const slot = getSingleLineSlotFromHint({
    item: "household-market-choice",
    tokenPath: `text.graphic.${props.role}`,
    role: paintedRole,
    text: getScalarTextFromChildren(native.children),
    fontSize: Number(native.fontSize),
    x: x + (canvasOffset?.x ?? 0),
    y: y + (canvasOffset?.y ?? 0),
    anchor,
    hint: { ...fit, bounds: _getCanvasBounds(localBounds, canvasOffset) },
  });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured || measured.profile === "classic") {
    return measured ? children : null;
  }
  const dataAttributes = Object.fromEntries(
    Object.entries(native).filter(([name]) => {
      return name.startsWith("data-");
    }),
  );
  return (
    <GenericText
      {...{ x, y, anchor, dataAttributes }}
      role={paintedRole}
      fill={native.fill}
      style={measured.style}
      run={measured.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
}

function _getCanvasBounds(
  localBounds: Props["localBounds"],
  canvasOffset: Props["canvasOffset"],
): StockTextRectangle | undefined {
  return localBounds && canvasOffset
    ? {
        ...localBounds,
        x: localBounds.x + canvasOffset.x,
        y: localBounds.y + canvasOffset.y,
      }
    : localBounds;
}
