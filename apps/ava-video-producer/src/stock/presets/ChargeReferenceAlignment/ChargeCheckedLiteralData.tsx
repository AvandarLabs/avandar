import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { ClassicLiteralDataText } from "../../primitives/LiteralDataText/ClassicLiteralDataText";
import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
import { useStockSingleLineTextSlot } from "../../primitives/useStockSingleLineTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  value: string;
  x: number;
  y: number;
  isAnimatedY?: boolean;
};

function _matchesSlot(
  slot: SingleLineTextSlot,
  role: ResolvedTypeStyle,
  props: Readonly<Props>,
): boolean {
  return (
    slot.text === props.value &&
    slot.x === props.x &&
    (props.isAnimatedY || slot.y === props.y) &&
    slot.policy === "single-line" &&
    slot.displayPolicy === "literal-data" &&
    slot.tokenPath === "text.graphic.data" &&
    (slot.anchor ?? "start") === "start" &&
    slot.fontSize === role.fontSize
  );
}

/** Paints one checked context-window literal value at its live vertical y. */
export function ChargeCheckedLiteralData(props: Readonly<Props>): ReactNode {
  const { slotId, value, x, y } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const data = tokens.text.graphic.data;
  const slot = useStockSingleLineTextSlot(slotId);
  if (!_matchesSlot(slot, data, props)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    role: data,
    fontSize: data.fontSize,
  });
  if (!measured.ok) {
    const summary = measured.issues
      .map((issue) => {
        return `${issue.item}/${issue.slotId}: ${issue.reason}`;
      })
      .join("\n");
    throw new Error(summary);
  }
  if (measured.value.style.profile === "classic") {
    return <ClassicLiteralDataText value={value} x={x} y={y} />;
  }
  const run =
    measured.value.profile === "generic"
      ? measured.value.layout.lines[0]?.run
      : undefined;
  return (
    <GenericLiteralDataText
      value={value}
      x={x}
      y={y}
      highlight={tokens.color.highlight}
      role={data}
      style={{ ...measured.value.style, textTransform: "none" }}
      run={run}
      slotId={slot.slotId}
    />
  );
}
