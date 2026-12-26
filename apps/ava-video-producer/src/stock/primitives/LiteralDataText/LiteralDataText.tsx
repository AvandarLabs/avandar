import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicLiteralDataText } from "./ClassicLiteralDataText";
import { GenericLiteralDataText } from "./GenericLiteralDataText";
import { getCheckedLiteralDataTextLayout } from "./getCheckedLiteralDataTextLayout";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  slotContext?: SingleLineTextSlot;
};

function _getStyle({
  role,
  checked,
}: Readonly<{ role: ResolvedTypeStyle; checked?: StockTextLayout }>) {
  if (checked) {
    return checked.style;
  }
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx: role.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!resolved.ok) {
    throw new Error(
      `Invalid literal data style: ${JSON.stringify(resolved.issues)}`,
    );
  }
  return resolved.value;
}
/**
 * Exact data retains raw aria and case. Generic draws measured marker sources
 * and post-table underlines. Optional producer context checks authored bounds.
 * Classic retains its original native text, whole graphemes and decoration.
 */
export function LiteralDataText(props: Readonly<Props>): ReactNode {
  const { value, x, y, color, slotContext } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const data = tokens.text.graphic.data;
  const checked = slotContext
    ? getCheckedLiteralDataTextLayout({
        value,
        x,
        y,
        role: data,
        slot: slotContext,
      })
    : undefined;
  const style = _getStyle({ role: data, checked });
  if (style.profile === "classic") {
    return <ClassicLiteralDataText value={value} x={x} y={y} color={color} />;
  }
  const genericProps = {
    value,
    x,
    y,
    color,
    role: data,
    highlight: tokens.color.highlight,
    style: { ...style, textTransform: "none" as const },
    run:
      checked?.profile === "generic" ? checked.layout.lines[0]?.run : undefined,
    slotId: slotContext?.slotId,
  };
  return <GenericLiteralDataText {...genericProps} />;
}
